(() => {
  const options = [
    { id: "campus", name: "วิทยาลัยยามเช้า", image: "assets/lab/wall-campus.webp" },
    { id: "network", name: "ห้องเครือข่ายยามค่ำ", image: "assets/lab/wall-network.webp" },
    { id: "mountain", name: "ภูเขา · ภาพเดิม", image: "assets/yosemite-wallpaper-v2.jpg" },
  ];
  const key = "netdesktop.wallpaper";
  let selected = options[0].id;

  function set(id) {
    const wallpaper = options.find((option) => option.id === id) || options[0];
    selected = wallpaper.id;
    const url = new URL(wallpaper.image, document.baseURI);
    document.documentElement.style.setProperty("--lab-wallpaper", `url("${url.href}")`);
    document.querySelectorAll("[data-wallpaper-select]").forEach((select) => (select.value = selected));
    try { localStorage.setItem(key, selected); } catch { /* Wallpaper still works for this page. */ }
  }

  document.querySelectorAll("[data-wallpaper-select]").forEach((select) => {
    options.forEach(({ id, name }) => select.add(new Option(name, id)));
    select.onchange = () => set(select.value);
  });
  try { selected = localStorage.getItem(key) || selected; } catch { /* Use the campus image. */ }
  set(selected);
  window.NetWallpapers = { options, get: () => selected, set };
})();
