// Crée les 3 webhooks Shopify dont l'app a besoin.
// Usage : node --env-file=.env.local scripts/creer-webhooks.mjs https://VOTRE-APP.vercel.app
const appUrl = process.argv[2];
if (!appUrl) throw new Error("Indiquez l'adresse de l'app, ex. https://ambassadeurs-8brns.vercel.app");
const shop = process.env.SHOPIFY_STORE_DOMAIN;
const version = process.env.SHOPIFY_API_VERSION || "2025-10";

async function token() {
  if (process.env.SHOPIFY_ADMIN_TOKEN) return process.env.SHOPIFY_ADMIN_TOKEN;
  const res = await fetch(`https://${shop}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: process.env.SHOPIFY_CLIENT_ID, client_secret: process.env.SHOPIFY_CLIENT_SECRET }),
  });
  const json = await res.json();
  if (!json.access_token) throw new Error("Jeton refusé : " + JSON.stringify(json));
  return json.access_token;
}

const t = await token();
for (const topic of ["ORDERS_PAID", "REFUNDS_CREATE", "ORDERS_CANCELLED"]) {
  const res = await fetch(`https://${shop}/admin/api/${version}/graphql.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": t },
    body: JSON.stringify({
      query: `mutation($topic: WebhookSubscriptionTopic!, $sub: WebhookSubscriptionInput!) {
        webhookSubscriptionCreate(topic: $topic, webhookSubscription: $sub) { webhookSubscription { id } userErrors { message } }
      }`,
      variables: { topic, sub: { uri: `${appUrl.replace(/\/$/, "")}/api/webhooks/shopify`, format: "JSON" } },
    }),
  });
  const json = await res.json();
  const r = json.data?.webhookSubscriptionCreate;
  console.log(topic, r?.userErrors?.length ? "ERREUR " + r.userErrors.map((e) => e.message).join(", ") : r ? "OK" : JSON.stringify(json));
}
