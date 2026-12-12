async function getJson(url) {
  for (let tries = 0; tries < 5; tries++) {
    const res = await fetch(url);
    if (res.status === 429 || res.status === 503) continue;
    if (!res.ok) throw new Error(`${res.status} for ${url}`);
    return res.json();
  }
  throw new Error(`gave up on ${url}`);
}

async function main() {
  let url = "https://api.devshastra.test/readings";
  let sum = 0;
  while (url) {
    const page = await getJson(url);
    for (const r of page.data) sum += r.value;
    url = page.next;
  }
  console.log(sum);
}

main();
