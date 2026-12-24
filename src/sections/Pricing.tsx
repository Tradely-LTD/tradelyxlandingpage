import { useEffect, useState } from "react";
import { Check, Clock } from "lucide-react";
import clsx from "clsx";
import { ButtonLink } from "../components/Button";
import SectionHeading from "../components/SectionHeading";
import { useRevealGroup } from "../hooks/useRevealGroup";

/**
 * Plans and prices, read live from the marketplace API.
 *
 * Prices, features and limits are edited by staff in the admin panel, so this
 * section fetches them instead of hard-coding a copy that drifts (the old
 * table still showed the retired Trial/Basic/Gold/Platinum plans). If the API
 * cannot be reached the snapshot below is shown, so the section never renders
 * empty.
 */
const API = import.meta.env.VITE_TRADELY_API_URL || "https://app.tradelyx.com";
const APP = import.meta.env.VITE_TRADELY_APP_URL || "https://web.tradelyx.com";

type Audience = "seller" | "buyer";
type Currency = "NGN" | "USD";
type Feature = { key: string; name: string; status: "live" | "coming_soon" };
type Plan = {
  key: string;
  name: string;
  audience: Audience;
  description: string | null;
  isFree: boolean;
  rank: number;
  pricePrefix: string | null;
  price: { year?: number };
  features: Feature[];
  limits: Record<string, number | null>;
};
type Plans = { currency: Currency; joiningFee: { amount: number; currency: string } | null; vat: { percent: number } | null; plans: Plan[] };

const LIMIT_TEXT: Record<string, (n: number | null) => string> = {
  rfq_per_month: (n) => (n === null ? "Unlimited requests (RFQs/LPOs)" : `${n} requests (RFQs/LPOs) a month`),
  quotes_per_month: (n) => (n === null ? "Unlimited quotes" : `${n} quotes a month`),
  active_products: (n) => (n === null ? "Unlimited product listings" : `${n} active products`),
  active_sell_offers: (n) => (n === null ? "Unlimited sell offers" : `${n} active sell offers`),
  ai_readings_per_day: (n) => (n === null ? "Unlimited AI document readings" : `${n} AI document readings a day`),
};
// Features that only restate a limit line; the limit line already says it.
const SAME_AS_LIMIT = new Set(["unlimited_listings", "unlimited_quotes", "unlimited_rfqs", "ai_readings"]);

const f = (key: string, name: string, status: Feature["status"] = "live"): Feature => ({ key, name, status });
const SELLER_BUILT = [f("export_rfqs", "Export RFQs"), f("lead_alerts", "Lead alerts"), f("export_docs", "Export document support"), f("analytics", "Analytics")];
const SNAPSHOT: Record<Currency, Plans> = (() => {
  const plans = (c: Currency): Plan[] => {
    const p = (ngn: number, usd: number) => ({ year: c === "NGN" ? ngn : usd });
    const sellerLimits = { quotes_per_month: null, active_products: null, active_sell_offers: null, ai_readings_per_day: 10 };
    return [
      { key: "free_seller", name: "Free Seller", audience: "seller", description: "Start selling on TradelyX for free.", isFree: true, rank: 0, pricePrefix: null, price: { year: 0 }, features: SELLER_BUILT, limits: { quotes_per_month: 3, active_products: 3, active_sell_offers: 3, ai_readings_per_day: 2 } },
      { key: "verified_seller", name: "Verified Seller", audience: "seller", description: "A Verified Seller badge, unlimited quotes and listings.", isFree: false, rank: 1, pricePrefix: null, price: p(60000, 50), features: [f("kyc_badge", "KYC verification and plan badge"), ...SELLER_BUILT, f("buyer_contact_details", "Buyer contact details", "coming_soon"), f("store_viewers", "Who viewed my store", "coming_soon")], limits: sellerLimits },
      { key: "exporter_pro", name: "Exporter Pro", audience: "seller", description: "For exporters: search priority, export requests and more.", isFree: false, rank: 2, pricePrefix: null, price: p(180000, 150), features: [f("kyc_badge", "KYC verification and plan badge"), ...SELLER_BUILT, f("search_priority", "Search priority", "coming_soon"), f("featured_listings", "Featured listings", "coming_soon")], limits: sellerLimits },
      { key: "trade_house", name: "Trade House", audience: "seller", description: "For large trading houses, with an account officer.", isFree: false, rank: 3, pricePrefix: "from", price: p(500000, 400), features: [f("kyc_badge", "KYC verification and plan badge"), f("account_officer", "Account officer"), ...SELLER_BUILT, f("multiple_users", "Multiple users", "coming_soon")], limits: sellerLimits },
      { key: "free_buyer", name: "Free Buyer", audience: "buyer", description: "Browse, order and pay for free.", isFree: true, rank: 0, pricePrefix: null, price: { year: 0 }, features: [f("lpo_tools", "LPO / procurement tools"), f("verified_seller_matching", "Matching to verified sellers")], limits: { rfq_per_month: 3, ai_readings_per_day: 2 } },
      { key: "sourcing_buyer", name: "Sourcing Buyer", audience: "buyer", description: "Unlimited requests and a Verified Buyer badge.", isFree: false, rank: 1, pricePrefix: null, price: p(75000, 60), features: [f("verified_buyer_badge", "Verified Buyer badge"), f("lpo_tools", "LPO / procurement tools"), f("verified_seller_matching", "Matching to verified sellers")], limits: { rfq_per_month: null, ai_readings_per_day: 10 } },
    ];
  };
  return {
    NGN: { currency: "NGN", joiningFee: { amount: 20000, currency: "NGN" }, vat: { percent: 7.5 }, plans: plans("NGN") },
    USD: { currency: "USD", joiningFee: { amount: 15, currency: "USD" }, vat: null, plans: plans("USD") },
  };
})();

function money(amount: number, currency: string) {
  return currency === "NGN" ? `₦${amount.toLocaleString("en-NG")}` : `$${amount.toLocaleString("en-US")}`;
}

export default function Pricing() {
  const [audience, setAudience] = useState<Audience>("seller");
  const [currency, setCurrency] = useState<Currency>("NGN");
  const [data, setData] = useState<Record<Currency, Plans>>(SNAPSHOT);
  const gridRef = useRevealGroup<HTMLDivElement>();

  useEffect(() => {
    let cancelled = false;
    (["NGN", "USD"] as const).forEach((c) => {
      fetch(`${API}/membership/plans?currency=${c}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (!cancelled && j?.success && Array.isArray(j.data?.plans) && j.data.plans.length) {
            setData((d) => ({ ...d, [c]: j.data as Plans }));
          }
        })
        .catch(() => {});
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const view = data[currency];
  const plans = view.plans.filter((p) => p.audience === audience).sort((a, b) => a.rank - b.rank);

  return (
    <section id="pricing" className="mx-auto max-w-[1440px] px-4 py-20 md:px-6">
      <div className="mx-auto max-w-[1300px]">
        <SectionHeading
          eyebrow="Plans"
          title="Pricing for every"
          gradientWord="need"
          subtitle="Start free. Upgrade when you need a badge buyers trust, more quotes and listings, or more requests."
        />

        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Toggle
            options={[
              ["seller", "I sell"],
              ["buyer", "I buy"],
            ]}
            value={audience}
            onChange={(v) => setAudience(v as Audience)}
          />
          <Toggle
            options={[
              ["NGN", "Nigeria (₦)"],
              ["USD", "Other countries ($)"],
            ]}
            value={currency}
            onChange={(v) => setCurrency(v as Currency)}
          />
        </div>

        <div
          ref={gridRef}
          className={clsx("mt-14 grid grid-cols-1 gap-6 sm:grid-cols-2", plans.length > 2 ? "lg:grid-cols-4" : "mx-auto max-w-[760px]")}
        >
          {plans.map((plan) => {
            const highlight = plan.rank === 1;
            const limits = Object.entries(plan.limits)
              .filter(([k]) => LIMIT_TEXT[k])
              .map(([k, n]) => LIMIT_TEXT[k](n));
            // What you get today first, then what is coming
            const features = plan.features
              .filter((x) => !SAME_AS_LIMIT.has(x.key))
              .sort((x, y) => Number(x.status !== "live") - Number(y.status !== "live"));
            const href = plan.isFree ? `${APP}/register` : `${APP}/pricing?audience=${plan.audience}`;
            return (
              <div
                key={plan.key}
                className={clsx(
                  "flex flex-col gap-5 rounded-2xl p-6",
                  highlight
                    ? "bg-signal/10 border-signal border shadow-[0_0_60px_-16px_rgba(47,227,127,0.5)]"
                    : "bg-bg-card border-border border",
                )}
              >
                {highlight && (
                  <span className="bg-lime w-fit rounded-full px-3 py-1 font-mono text-xs font-bold text-[#07240f]">Most Popular</span>
                )}
                <div>
                  <h3 className="text-text-primary text-xl font-bold">{plan.name}</h3>
                  {plan.description && <p className="text-text-dim mt-1 text-sm">{plan.description}</p>}
                </div>

                <div>
                  {plan.isFree ? (
                    <span className="font-display text-text-primary text-3xl font-medium">FREE</span>
                  ) : (
                    <>
                      {plan.pricePrefix && <span className="text-text-dim text-sm">{plan.pricePrefix} </span>}
                      <span className="font-display text-text-primary text-3xl font-medium">{money(plan.price.year ?? 0, view.currency)}</span>
                      <span className="text-text-dim text-sm"> / year</span>
                    </>
                  )}
                </div>

                <ButtonLink href={href} className="w-full justify-center" variant={highlight ? "primary" : "secondary"}>
                  {plan.isFree ? "Start free" : `Choose ${plan.name}`}
                </ButtonLink>

                <div>
                  <p className="text-text-dim text-sm font-bold">What's included?</p>
                  <ul className="mt-3 flex flex-col gap-2.5">
                    {limits.map((line) => (
                      <li key={line} className="text-text-secondary flex items-start gap-2 text-sm">
                        <Check className="text-lime mt-0.5 size-4 shrink-0" strokeWidth={3} />
                        <span>{line}</span>
                      </li>
                    ))}
                    {features.map((x) => (
                      <li key={x.key} className={clsx("flex items-start gap-2 text-sm", x.status === "live" ? "text-text-secondary" : "text-text-dim")}>
                        {x.status === "live" ? (
                          <Check className="text-lime mt-0.5 size-4 shrink-0" strokeWidth={3} />
                        ) : (
                          <Clock className="mt-0.5 size-4 shrink-0" />
                        )}
                        <span>
                          {x.name}
                          {x.status !== "live" && (
                            <span className="border-border ml-2 rounded-full border px-2 py-0.5 font-mono text-[10px] tracking-wider uppercase">
                              Coming soon
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            );
          })}
        </div>

        <div className="text-text-dim mx-auto mt-10 max-w-2xl space-y-1 text-center text-sm">
          {view.joiningFee && (
            <p>A one-time joining fee of {money(view.joiningFee.amount, view.joiningFee.currency)} is added to your first paid plan.</p>
          )}
          {view.vat && <p>Prices exclude VAT. VAT at {view.vat.percent}% is added at checkout for members in Nigeria.</p>}
          <p>Plans are paid once a year and do not renew automatically.</p>
        </div>
      </div>
    </section>
  );
}

function Toggle({ options, value, onChange }: { options: [string, string][]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="border-border inline-flex rounded-lg border p-1">
      {options.map(([v, label]) => (
        <button
          key={v}
          onClick={() => onChange(v)}
          className={clsx(
            "rounded-md px-4 py-1.5 text-sm font-bold transition-colors",
            value === v ? "bg-lime text-[#07240f]" : "text-text-secondary hover:text-text-primary",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
