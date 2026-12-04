import "./style.css";
import { io } from "socket.io-client";
import { createUniverse } from "./scenes/UniverseScene.js";
import { letterText, memories, surpriseMessage } from "./content.js";

const $ = (selector) => document.querySelector(selector);
const app = $("#app");
const boot = $("#bootScreen");
let disposed = false;

// Boot sequence: short, skippable and never blocks the page indefinitely.
let bootDone = false;
const finishBoot = () => {
  if (bootDone) return;
  bootDone = true;
  boot.classList.add("boot-out");
  app.setAttribute("aria-hidden", "false");
  window.setTimeout(() => boot.remove(), 850);
};
const progress = $("#bootProgress");
const status = $("#bootStatus");
let progressValue = 0;
const bootTimer = window.setInterval(() => {
  progressValue = Math.min(100, progressValue + 13 + Math.random() * 16);
  progress.style.width = `${progressValue}%`;
  status.textContent = progressValue < 40 ? "Waking up the stars…" : progressValue < 78 ? "Opening the portal…" : "Almost there…";
  if (progressValue >= 100) { window.clearInterval(bootTimer); window.setTimeout(finishBoot, 350); }
}, 150);
$("#skipIntro").addEventListener("click", () => { window.clearInterval(bootTimer); finishBoot(); });

// Main Three.js scene.
let disposeUniverse = () => {};
try { disposeUniverse = createUniverse($("#home")); }
catch (error) { console.warn("3D renderer unavailable; continuing with the visual fallback.", error); $("#home").classList.add("no-webgl"); }

// Accessible section navigation and active-state tracking.
const nav = $(".nav");
$("#menuToggle").addEventListener("click", () => {
  const open = nav.classList.toggle("nav-open");
  $("#menuToggle").setAttribute("aria-expanded", String(open));
});
const navLinks = [...document.querySelectorAll(".nav-link")];
const sections = [...document.querySelectorAll("main section[id]")];
const observer = new IntersectionObserver((entries) => {
  const visible = entries.filter((entry) => entry.isIntersecting).sort((a,b) => b.intersectionRatio-a.intersectionRatio)[0];
  if (!visible) return;
  navLinks.forEach((link) => {
    const active = link.getAttribute("href") === `#${visible.target.id}`;
    link.classList.toggle("active", active);
    if (active) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
  });
}, { rootMargin: "-18% 0px -58% 0px", threshold: [0, .15, .4] });
sections.forEach((section) => observer.observe(section));
navLinks.forEach((link) => link.addEventListener("click", () => { nav.classList.remove("nav-open"); $("#menuToggle").setAttribute("aria-expanded", "false"); }));
$("#enterButton").addEventListener("click", () => $("#memories").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));

// Render personal memory cards. Missing images get a graceful designed placeholder.
const memoryGrid = $("#memoryGrid");
memories.forEach((memory, index) => {
  const card = document.createElement("article"); card.className = "memory-card";
  const media = document.createElement("div"); media.className = `memory-media memory-tone-${index % 3}`;
  const img = document.createElement("img"); img.src = memory.image; img.alt = memory.title; img.loading = "lazy";
  img.addEventListener("error", () => { img.remove(); media.classList.add("no-photo"); const mark = document.createElement("span"); mark.className = "memory-mark"; mark.textContent = String(index + 1).padStart(2,"0"); media.append(mark); }, { once: true });
  media.append(img);
  const body = document.createElement("div"); body.className = "memory-body";
  const title = document.createElement("h3"); title.textContent = memory.title;
  const caption = document.createElement("p"); caption.textContent = memory.caption;
  body.append(title, caption); card.append(media, body); memoryGrid.append(card);
});

// Letter typewriter, respects reduced-motion and uses textContent (not HTML).
const letterNode = $("#letterText");
if (matchMedia("(prefers-reduced-motion: reduce)").matches) letterNode.textContent = letterText;
else {
  let char = 0;
  const typeNext = () => { if (disposed || char >= letterText.length) return; letterNode.textContent += letterText[char++]; window.setTimeout(typeNext, letterText[char-1] === "\n" ? 260 : 24); };
  const letterObserver = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { letterObserver.disconnect(); typeNext(); } });
  letterObserver.observe(letterNode);
}

// Surprise reveal and lightweight canvas confetti.
const giftButton = $("#giftButton");
const canvas = $("#confettiCanvas");
const ctx = canvas.getContext("2d");
let confettiFrame = 0;
function burstConfetti() {
  const rect = canvas.getBoundingClientRect(); const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = rect.width * dpr; canvas.height = rect.height * dpr; ctx.setTransform(dpr,0,0,dpr,0,0);
  const bits = Array.from({length: 110}, () => ({ x: rect.width/2, y: rect.height*.3, vx:(Math.random()-.5)*8, vy:Math.random()*-8-2, size:Math.random()*5+2, life:80+Math.random()*40, hue:Math.random()*90+285 }));
  cancelAnimationFrame(confettiFrame);
  const draw = () => { ctx.clearRect(0,0,rect.width,rect.height); let alive = false; bits.forEach((b) => { if (b.life <= 0) return; alive=true; b.x+=b.vx; b.y+=b.vy; b.vy+=.13; b.vx*=.99; b.life--; ctx.fillStyle=`hsla(${b.hue},90%,72%,${Math.min(1,b.life/22)})`; ctx.fillRect(b.x,b.y,b.size,b.size*1.7); }); if (alive) confettiFrame=requestAnimationFrame(draw); else ctx.clearRect(0,0,rect.width,rect.height); };
  draw();
}
giftButton.addEventListener("click", () => {
  const opened = giftButton.getAttribute("aria-expanded") !== "true";
  giftButton.setAttribute("aria-expanded", String(opened)); giftButton.classList.toggle("opened", opened);
  $("#surpriseMessage").textContent = opened ? surpriseMessage : "Whenever you're ready.";
  if (opened && !matchMedia("(prefers-reduced-motion: reduce)").matches) burstConfetti();
});

// Optional sound: starts only after an explicit user click; no audio autoplay.
let audioContext = null; let soundOn = false;
$("#soundToggle").addEventListener("click", async () => {
  soundOn = !soundOn; $("#soundToggle").setAttribute("aria-pressed", String(soundOn)); $("#soundToggle span").textContent = soundOn ? "ON" : "OFF";
  if (soundOn) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) { audioContext ||= new AudioCtx(); await audioContext.resume(); const osc=audioContext.createOscillator(); const gain=audioContext.createGain(); osc.type="sine"; osc.frequency.value=523.25; gain.gain.setValueAtTime(.0001,audioContext.currentTime); gain.gain.exponentialRampToValueAtTime(.025,audioContext.currentTime+.08); gain.gain.exponentialRampToValueAtTime(.0001,audioContext.currentTime+.8); osc.connect(gain).connect(audioContext.destination); osc.start(); osc.stop(audioContext.currentTime+.82); }
  }
});
$("#settingsToggle").addEventListener("click", () => document.body.classList.toggle("reduced-glow"));

// Same-origin Socket.IO presence + opt-in reactions. No personal messages are stored.
const socket = io({ autoConnect: true, reconnectionAttempts: 5, timeout: 8000 });
const statusText = $(".status-pill span");
socket.on("connect", () => { statusText.textContent = "Connected to this universe"; socket.emit("presence:join", "pyaar-universe"); });
socket.on("disconnect", () => { statusText.textContent = "Offline preview mode"; });
socket.on("connect_error", () => { statusText.textContent = "Offline preview mode"; });
socket.on("presence:count", (count) => { statusText.textContent = `${count} visitor${count === 1 ? "" : "s"} in this universe`; });

fetch("/api/health").then((r) => r.ok ? r.json() : Promise.reject()).then((data) => console.info(`${data.app}: ${data.status}`)).catch(() => {});
window.addEventListener("pagehide", () => { disposed=true; observer.disconnect(); disposeUniverse(); cancelAnimationFrame(confettiFrame); if (audioContext) audioContext.close(); socket.disconnect(); }, { once: true });
