async function main() {
  let url = "https://api.devshastra.test/users?status=active";
  let count = 0;
  while (url) {
    const page = await (await fetch(url)).json();
    count += page.data.length;
    url = page.next;
  }
  console.log(count);
}

main();
