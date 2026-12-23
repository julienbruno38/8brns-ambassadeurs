import "server-only";
import crypto from "node:crypto";
import { unstable_cache } from "next/cache";

const domain = () => process.env.SHOPIFY_STORE_DOMAIN!;
const version = () => process.env.SHOPIFY_API_VERSION || "2025-10";

export function shopifyConfigured() {
  return Boolean(
    process.env.SHOPIFY_STORE_DOMAIN &&
      (process.env.SHOPIFY_ADMIN_TOKEN || (process.env.SHOPIFY_CLIENT_ID && process.env.SHOPIFY_CLIENT_SECRET))
  );
}

let cachedToken: { value: string; expiresAt: number } | null = null;

/**
 * Jeton d'accès à l'API Admin.
 * - App créée dans le Dev Dashboard Shopify : jeton obtenu avec l'ID client et le secret (valable 24 h, renouvelé ici).
 * - Ancienne app personnalisée créée dans l'admin : jeton fixe SHOPIFY_ADMIN_TOKEN.
 */
async function accessToken() {
  if (process.env.SHOPIFY_ADMIN_TOKEN) return process.env.SHOPIFY_ADMIN_TOKEN;
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;
  const res = await fetch(`https://${domain()}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: process.env.SHOPIFY_CLIENT_ID!,
      client_secret: process.env.SHOPIFY_CLIENT_SECRET!,
    }),
    cache: "no-store",
  });
  const json = await res.json();
  if (!res.ok || !json.access_token) throw new Error(`Shopify : jeton refusé (${JSON.stringify(json)})`);
  cachedToken = { value: json.access_token, expiresAt: Date.now() + Number(json.expires_in ?? 86399) * 1000 };
  return cachedToken.value;
}

/** Appel à l'API Admin GraphQL de Shopify. */
export async function shopifyGraphql<T = any>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`https://${domain()}/admin/api/${version()}/graphql.json`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Access-Token": await accessToken(),
    },
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
  });
  const json = await res.json();
  if (!res.ok || json.errors) {
    throw new Error(`Shopify : ${JSON.stringify(json.errors ?? json)}`);
  }
  return json.data as T;
}

function assertNoUserErrors(errors: { message: string }[] | undefined, what: string) {
  if (errors && errors.length) throw new Error(`${what} : ${errors.map((e) => e.message).join(", ")}`);
}

/** Crée le code promo de l'ambassadeur (remise client en %, utilisable sans limite). */
export async function createInfluencerCode(code: string, percent: number, influencerName: string) {
  const data = await shopifyGraphql(
    `mutation($input: DiscountCodeBasicInput!) {
      discountCodeBasicCreate(basicCodeDiscount: $input) {
        codeDiscountNode { id }
        userErrors { field message }
      }
    }`,
    {
      input: {
        title: `Ambassadeur ${influencerName} (${code})`,
        code,
        startsAt: new Date().toISOString(),
        context: { all: "ALL" },
        customerGets: { value: { percentage: percent / 100 }, items: { all: true } },
        appliesOncePerCustomer: false,
        combinesWith: { shippingDiscounts: true, orderDiscounts: false, productDiscounts: false },
      },
    }
  );
  assertNoUserErrors(data.discountCodeBasicCreate.userErrors, "Création du code promo");
  return data.discountCodeBasicCreate.codeDiscountNode.id as string;
}

/** Vérifie qu'aucune réduction n'utilise déjà ce code dans la boutique. */
export async function codeExistsInShop(code: string) {
  const data = await shopifyGraphql(
    `query($code: String!) { codeDiscountNodeByCode(code: $code) { id } }`,
    { code }
  );
  return Boolean(data.codeDiscountNodeByCode);
}

export type ShopProduct = {
  id: string;
  title: string;
  image: string | null;
  variants: { id: string; title: string; price: number; available: boolean }[];
};

const CATALOG_SECONDS = 300;

/** Catalogue de la boutique, gardé 5 minutes au plus. Prix et stock sont revérifiés chez Shopify à la commande. */
export function listProducts() {
  const slot = Math.floor(Date.now() / (CATALOG_SECONDS * 1000));
  return unstable_cache(fetchProducts, ["catalogue", String(slot)], { revalidate: CATALOG_SECONDS })();
}

/** Catalogue de la boutique (produits actifs). */
async function fetchProducts(): Promise<ShopProduct[]> {
  const data = await shopifyGraphql(
    `query {
      products(first: 100, query: "status:active", sortKey: TITLE) {
        nodes {
          id title
          featuredMedia { preview { image { url(transform: { maxWidth: 600 }) } } }
          variants(first: 30) { nodes { id title price availableForSale } }
        }
      }
    }`
  );
  return data.products.nodes.map((p: any) => ({
    id: p.id,
    title: p.title,
    image: p.featuredMedia?.preview?.image?.url ?? null,
    variants: p.variants.nodes.map((v: any) => ({
      id: v.id,
      title: v.title,
      price: Number(v.price),
      available: v.availableForSale,
    })),
  }));
}

/** Prix actuels des variantes demandées (pour ne jamais faire confiance au navigateur). */
export async function getVariants(ids: string[]) {
  const data = await shopifyGraphql(
    `query($ids: [ID!]!) { nodes(ids: $ids) { ... on ProductVariant { id title price availableForSale product { title } } } }`,
    { ids }
  );
  return (data.nodes as any[]).filter(Boolean).map((v) => ({
    id: v.id as string,
    title: `${v.product.title}${v.title !== "Default Title" ? " – " + v.title : ""}`,
    price: Number(v.price),
    available: Boolean(v.availableForSale),
  }));
}

/** Crée et valide une commande payée à 100 % en points, livraison offerte en point relais. */
export async function createPointsOrder(args: {
  email: string;
  firstName: string;
  lastName: string;
  address1: string;
  zip: string;
  city: string;
  phone?: string | null;
  relayPoint: string;
  lines: { variantId: string; quantity: number }[];
  note: string;
}) {
  const created = await shopifyGraphql(
    `mutation($input: DraftOrderInput!) {
      draftOrderCreate(input: $input) { draftOrder { id } userErrors { field message } }
    }`,
    {
      input: {
        email: args.email,
        note: `${args.note}\nPoint relais choisi : ${args.relayPoint}`,
        tags: ["ambassadeur", "paye-en-points"],
        lineItems: args.lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
        appliedDiscount: { title: "Points ambassadeur", value: 100, valueType: "PERCENTAGE" },
        shippingLine: { title: "Point relais (offert)", priceWithCurrency: { amount: "0", currencyCode: "EUR" } },
        shippingAddress: {
          firstName: args.firstName,
          lastName: args.lastName,
          address1: args.address1,
          zip: args.zip,
          city: args.city,
          countryCode: "FR",
          phone: args.phone ?? undefined,
        },
        customAttributes: [{ key: "Point relais", value: args.relayPoint }],
      },
    }
  );
  assertNoUserErrors(created.draftOrderCreate.userErrors, "Création de la commande");
  const completed = await shopifyGraphql(
    `mutation($id: ID!) {
      draftOrderComplete(id: $id) { draftOrder { order { id name } } userErrors { field message } }
    }`,
    { id: created.draftOrderCreate.draftOrder.id }
  );
  assertNoUserErrors(completed.draftOrderComplete.userErrors, "Validation de la commande");
  return completed.draftOrderComplete.draftOrder.order as { id: string; name: string };
}

/** Vérifie la signature d'un webhook Shopify. */
export function verifyWebhook(rawBody: string, hmacHeader: string | null) {
  const secret = process.env.SHOPIFY_WEBHOOK_SECRET || process.env.SHOPIFY_CLIENT_SECRET;
  if (!secret || !hmacHeader) return false;
  const digest = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("base64");
  const a = Buffer.from(digest);
  const b = Buffer.from(hmacHeader);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export type ShopCode = {
  id: string;
  title: string;
  code: string;
  status: string;
  percent: number | null;
  uses: number;
  sales: number | null; // CA généré avec le code depuis sa création (null si Shopify ne le fournit pas)
};

const CODE_FIELDS = (withSales: boolean) => `
  id
  discount {
    __typename
    ... on DiscountCodeBasic {
      title status asyncUsageCount
      ${withSales ? "totalSales { amount }" : ""}
      codes(first: 1) { nodes { code } }
      customerGets { value { ... on DiscountPercentage { percentage } } }
    }
  }`;

/** Tous les codes promo « classiques » (pourcentage ou montant) de la boutique, avec leurs ventes. */
export async function listShopCodes(): Promise<ShopCode[]> {
  const run = async (withSales: boolean) => {
    const out: ShopCode[] = [];
    let after: string | null = null;
    for (let page = 0; page < 20; page++) {
      const data: any = await shopifyGraphql(
        `query($after: String) {
          discountNodes(first: 100, after: $after, query: "method:code", sortKey: TITLE) {
            pageInfo { hasNextPage endCursor }
            nodes { ${CODE_FIELDS(withSales)} }
          }
        }`,
        { after }
      );
      for (const n of data.discountNodes.nodes) {
        const d = n.discount;
        if (d?.__typename !== "DiscountCodeBasic") continue;
        const code = d.codes?.nodes?.[0]?.code;
        if (!code) continue;
        out.push({
          id: n.id,
          title: d.title,
          code,
          status: d.status,
          percent: d.customerGets?.value?.percentage != null ? Math.round(d.customerGets.value.percentage * 100) : null,
          uses: Number(d.asyncUsageCount ?? 0),
          sales: withSales && d.totalSales ? Number(d.totalSales.amount) : null,
        });
      }
      if (!data.discountNodes.pageInfo.hasNextPage) break;
      after = data.discountNodes.pageInfo.endCursor;
    }
    return out;
  };
  try {
    return await run(true);
  } catch (e) {
    if (String((e as Error).message).includes("totalSales")) return run(false);
    throw e;
  }
}

/** Codes promo utilisés par commande depuis une date (commandes non annulées). */
export async function ordersWithCodesSince(sinceIso: string): Promise<{ id: string; createdAt: string; codes: string[] }[]> {
  const out: { id: string; createdAt: string; codes: string[] }[] = [];
  let after: string | null = null;
  for (let page = 0; page < 30; page++) {
    const data: any = await shopifyGraphql(
      `query($after: String, $q: String) {
        orders(first: 100, after: $after, query: $q, sortKey: CREATED_AT) {
          pageInfo { hasNextPage endCursor }
          nodes { legacyResourceId createdAt cancelledAt discountCodes }
        }
      }`,
      { after, q: `created_at:>='${sinceIso}'` }
    );
    for (const o of data.orders.nodes) {
      if (o.cancelledAt || !o.discountCodes?.length) continue;
      out.push({ id: String(o.legacyResourceId), createdAt: o.createdAt, codes: o.discountCodes });
    }
    if (!data.orders.pageInfo.hasNextPage) break;
    after = data.orders.pageInfo.endCursor;
  }
  return out;
}

/** Identifiant Shopify d'un code promo existant (ou null). */
export async function shopCodeId(code: string): Promise<string | null> {
  const data = await shopifyGraphql(`query($code: String!) { codeDiscountNodeByCode(code: $code) { id } }`, { code });
  return data.codeDiscountNodeByCode?.id ?? null;
}

/** Désactive un code promo de la boutique (réactivable ensuite dans Shopify). */
export async function deactivateCode(code: string, knownId?: string | null) {
  const id = knownId || (await shopCodeId(code));
  if (!id) return false;
  const data = await shopifyGraphql(
    `mutation($id: ID!) { discountCodeDeactivate(id: $id) { userErrors { message } } }`,
    { id }
  );
  return (data.discountCodeDeactivate?.userErrors ?? []).length === 0;
}
