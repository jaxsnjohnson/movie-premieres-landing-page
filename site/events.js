const list = document.querySelector("#events");
const status = document.querySelector("#status");
const maxDelay = 2_147_483_647;

const backdrop = document.querySelector("#poster-backdrop");
const touchLayout = matchMedia("(hover: none)");
const carousel = matchMedia("(max-width: 650px)");
let hoveredCard = null;
let selectedCard = null;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let paintedCard = null;
let exitTimer;
let cleanupTimer;
let pendingFrame = 0;

function centeredCard() {
  const horizontal = carousel.matches;
  const center = horizontal ? list.clientWidth / 2 : innerHeight / 2;
  let nearest = null;
  let distance = Infinity;
  for (const card of list.querySelectorAll(".event")) {
    const rect = card.getBoundingClientRect();
    if (rect.bottom <= 0 || rect.top >= innerHeight) continue;
    const midpoint = horizontal ? (rect.left + rect.right) / 2 : (rect.top + rect.bottom) / 2;
    const offset = Math.abs(midpoint - center);
    if (offset < distance) {
      nearest = card;
      distance = offset;
    }
  }
  return nearest;
}

function refreshBackdrop() {
  const focusedCard = list.querySelector(".event:focus-visible");
  const card = (hoveredCard?.isConnected && hoveredCard) || focusedCard ||
    ((carousel.matches || touchLayout.matches) ? centeredCard() : null);
  if (card === selectedCard) return;
  selectedCard?.classList.remove("highlighted");
  selectedCard = card;
  clearTimeout(exitTimer);
  if (!card) {
    // Crossing a grid gutter should feel like one continuous interaction.
    exitTimer = setTimeout(() => {
      backdrop.classList.remove("visible");
      paintedCard = null;
    }, 140);
    return;
  }
  card.classList.add("highlighted");
  if (card === paintedCard) return;
  paintedCard = card;
  const layer = document.createElement("span");
  const image = card.querySelector(".artwork");
  layer.style.backgroundImage = image ? 'url("' + image.src + '")' : "none";
  layer.style.backgroundColor = card.style.getPropertyValue("--event-theme");
  clearTimeout(cleanupTimer);
  if (reducedMotion.matches) {
    backdrop.replaceChildren(layer);
  } else {
    // Keep the current composite underneath while the new poster fades in.
    backdrop.append(layer);
    cleanupTimer = setTimeout(() => backdrop.replaceChildren(layer), 560);
  }
  backdrop.classList.add("visible");
}

function queueTouchUpdate() {
  if ((!touchLayout.matches && !carousel.matches) || pendingFrame) return;
  pendingFrame = requestAnimationFrame(() => {
    pendingFrame = 0;
    refreshBackdrop();
  });
}
list.addEventListener("scroll", queueTouchUpdate, { passive: true });
carousel.addEventListener("change", refreshBackdrop);
window.addEventListener("scroll", queueTouchUpdate, { passive: true });
window.addEventListener("resize", queueTouchUpdate);
touchLayout.addEventListener("change", refreshBackdrop);

function formatDate(event) {
  const day = new Date(event.date + "T12:00:00Z");
  const date = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(day);
  if (!event.time) return date;

  const clock = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "numeric",
    timeZone: "UTC",
  }).format(new Date(event.date + "T" + event.time + ":00Z"));
  return date + " at " + clock;
}

function createCard(event) {
  const item = document.createElement("li");
  const card = document.createElement(event.invite ? "a" : "article");
  card.className = "event";
  item.addEventListener("pointerenter", e => {
    if (e.pointerType !== "touch") {
      hoveredCard = card;
      refreshBackdrop();
    }
  });
  item.addEventListener("pointerleave", () => {
    if (hoveredCard === card) hoveredCard = null;
    refreshBackdrop();
  });
  card.addEventListener("focus", () => {
    hoveredCard = null;
    refreshBackdrop();
  });
  card.addEventListener("blur", () => queueMicrotask(refreshBackdrop));
  card.style.setProperty("--event-theme", event.theme);
  card.style.setProperty("--event-theme-end", event.themeEnd);

  const image = document.createElement("img");
  image.className = "artwork";
  image.alt = "";
  image.src = "./images/" + event.image;
  image.addEventListener("error", () => image.remove(), { once: true });

  const details = document.createElement("div");
  details.className = "details";
  const heading = document.createElement("h2");
  heading.className = "event-title";
  if (event.type) heading.classList.add(event.type);
  heading.textContent = event.title;
  const dateLine = document.createElement("p");
  const time = document.createElement("time");
  time.dateTime = event.startsAt || event.date;
  time.textContent = formatDate(event);
  if (event.invite) {
    card.href = event.invite;
    card.addEventListener("pointerdown", e => {
      if (e.pointerType === "touch") card.classList.add("pressed");
    });
    card.addEventListener("lostpointercapture", () => card.classList.remove("pressed"));
    card.setAttribute("aria-label", "Open invite for " + event.title + ", " + time.textContent);
    const action = document.createElement("span");
    action.className = "invite-action";
    action.setAttribute("aria-hidden", "true");
    action.textContent = "Open invite ↗";
    card.append(action);
  }
  dateLine.append(time);
  details.append(heading, dateLine);

  if (event.venue) {
    const venue = document.createElement("p");
    venue.textContent = event.venue;
    details.append(venue);
  }

  card.append(image);
  if (event.slug === "doomsday") {
    const hourglasses = document.createElement("div");
    hourglasses.className = "hourglasses";
    hourglasses.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 15; i++) {
      const particle = document.createElement("span");
      particle.textContent = "⌛";
      particle.style.left = ((i * 37 + 4) % 96) + "%";
      const duration = 5.2 + ((i * 3) % 7) * 0.45;
      particle.style.animationDuration = duration + "s";
      particle.style.animationDelay = -(duration * ((i * 7) % 15) / 15) + "s";
      particle.style.setProperty("--drift", ((i % 2 ? -1 : 1) * (10 + i)) + "px");
      particle.style.setProperty("--tilt", ((i * 31) % 90 - 45) + "deg");
      hourglasses.append(particle);
    }
    card.append(hourglasses);
    const pause = document.createElement("button");
    pause.type = "button";
    pause.className = "hourglass-control";
    pause.textContent = "Ⅱ";
    pause.setAttribute("aria-label", "Pause falling hourglasses");
    pause.addEventListener("click", () => {
      const paused = hourglasses.classList.toggle("paused");
      pause.textContent = paused ? "▶" : "Ⅱ";
      pause.setAttribute("aria-label", paused ? "Resume falling hourglasses" : "Pause falling hourglasses");
    });
    item.append(pause);
  }
  card.append(details);
  item.append(card);
  return item;
}

async function getJson(path) {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) throw new Error("Could not load " + path);
  return response.json();
}

async function loadEvents() {
  const schedule = await getJson("./schedule.json");
  const upcoming = schedule.filter(({ expires }) => expires > Date.now());
  const results = await Promise.allSettled(upcoming.map(async ({ id, expires }) => ({
    expires,
    event: await getJson("./events/" + id + ".json"),
  })));
  const items = results.flatMap(result => {
    if (result.status !== "fulfilled" || result.value.expires <= Date.now()) return [];
    const { expires, event } = result.value;
    const card = createCard(event);
    list.append(card);
    return [{ expires, card }];
  });

  const failed = results.some(result => result.status === "rejected");
  let timer;
  function removeExpired() {
    clearTimeout(timer);
    const now = Date.now();
    let nextExpiry = Infinity;
    for (const { expires, card } of items) {
      if (expires <= now) card.remove();
      else nextExpiry = Math.min(nextExpiry, expires);
    }

    refreshBackdrop();
    const count = list.childElementCount;
    document.querySelector("#event-count").textContent = count ? count + (count === 1 ? " Event" : " Events") : "";
    status.hidden = list.childElementCount > 0 && !failed;
    status.textContent = failed
      ? "Some premieres could not load. Refresh to try again."
      : "No upcoming premieres.";
    if (nextExpiry < Infinity) {
      timer = setTimeout(removeExpired, Math.min(nextExpiry - now, maxDelay));
    }
  }

  document.addEventListener("visibilitychange", removeExpired);
  window.addEventListener("pageshow", removeExpired);
  removeExpired();
}

loadEvents().catch(() => {
  status.textContent = "Could not load upcoming premieres. Refresh to try again.";
});
