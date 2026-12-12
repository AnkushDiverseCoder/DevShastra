const BASE = "https://api.devshastra.test";

async function all(url) {
  const items = [];
  while (url) {
    const page = await (await fetch(url)).json();
    items.push(...page.data);
    url = page.next;
  }
  return items;
}

async function main() {
  let best = null;
  for (const c of await all(`${BASE}/customers`)) {
    const orders = await all(`${BASE}/customers/${c.id}/orders`);
    const total = orders.reduce((s, o) => s + o.amount_paise, 0);
    if (best === null || total > best.total || (total === best.total && c.id < best.id)) best = { ...c, total };
  }
  console.log(best ? `${best.name} ${best.total}` : "none");
}

main();
