const invite = document.getElementById("invite");
const statusLine = document.getElementById("opening");
const expires = Number(document.body.dataset.expires);

function stillUpcoming() {
  if (Date.now() < expires) return true;
  statusLine.classList.remove("loading");
  statusLine.textContent = "This screening has passed.";
  invite.hidden = true;
  return false;
}

if (stillUpcoming()) {
  statusLine.textContent = "Opening Apple Invites…";
  statusLine.classList.add("loading");
  const timer = setTimeout(() => {
    if (stillUpcoming()) location.replace(invite.href);
  }, 850);
  window.addEventListener("pagehide", () => clearTimeout(timer), { once: true });
}
