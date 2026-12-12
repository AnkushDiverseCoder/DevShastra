const BASE = "https://api.devshastra.test";
const names = new Map();

async function owner(id) {
  if (id === null) return "unassigned";
  if (!names.has(id)) {
    const res = await fetch(`${BASE}/users/${id}`);
    names.set(id, res.status === 404 ? "former member" : (await res.json()).name);
  }
  return names.get(id);
}

async function main() {
  let url = `${BASE}/tasks`;
  while (url) {
    const page = await (await fetch(url)).json();
    for (const t of page.data) console.log(`${t.title}: ${await owner(t.owner_id)}`);
    url = page.next;
  }
}

main();
