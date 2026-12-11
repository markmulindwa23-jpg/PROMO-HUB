import { authApi } from "./marketplace-api.js";

const $ = (id) => document.getElementById(id);
let mode = "signin";
let busy = false;

function notify(message, type = "success") {
  if (typeof window.showToast === "function") window.showToast(message, type);
  else window.alert(message);
}

function setAccount(user) {
  window.PROMOHUB_AUTH_STATE = user ? {
    id: user.id, email: user.email,
    name: user.user_metadata?.full_name || user.email?.split("@")[0] || "Account"
  } : null;
  const label = $("account-nav-label");
  if (label) label.textContent = user
    ? (user.user_metadata?.full_name || user.email || "My Account").split(" ")[0]
    : "Sign In / Register";
  window.dispatchEvent(new CustomEvent("promohub:auth-change", { detail: window.PROMOHUB_AUTH_STATE }));
}

function renderAuthModal() {
  const isRegister = mode === "register";
  window.openModal(`
    <div class="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
      <div><h3 class="font-extrabold text-sm text-slate-900">${isRegister ? "Create your PROMO-HUB account" : "Welcome back to PROMO-HUB"}</h3>
      <p class="text-[11px] text-slate-500 mt-1">${isRegister ? "Join buyers and sellers across Uganda." : "Sign in to continue to the marketplace."}</p></div>
      <button type="button" onclick="closeModal()" class="text-slate-400 hover:text-slate-800 text-lg cursor-pointer">&times;</button>
    </div>
    <form id="promohub-auth-form" class="p-5 space-y-3">
      ${isRegister ? `
      <div><label class="block text-xs font-bold text-slate-700 mb-1">Full name</label>
      <input id="auth-full-name" required minlength="2" autocomplete="name" class="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm" placeholder="Your full name"></div>
      <div><label class="block text-xs font-bold text-slate-700 mb-1">Phone (optional)</label>
      <input id="auth-phone" type="tel" autocomplete="tel" class="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm" placeholder="+256..."></div>` : ""}
      <div><label class="block text-xs font-bold text-slate-700 mb-1">Email address</label>
      <input id="auth-email" type="email" required autocomplete="email" class="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm" placeholder="you@example.com"></div>
      <div><label class="block text-xs font-bold text-slate-700 mb-1">Password</label>
      <input id="auth-password" type="password" required minlength="8" autocomplete="${isRegister ? "new-password" : "current-password"}" class="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm" placeholder="At least 8 characters"></div>
      <p id="auth-error" class="hidden text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5" role="alert"></p>
      <button id="auth-submit" type="submit" style="background-color:var(--navy-primary)" class="w-full py-2.5 rounded-lg text-white text-sm font-bold">${isRegister ? "Create account" : "Sign in"}</button>
      <p class="text-center text-xs text-slate-600">${isRegister ? "Already have an account?" : "New to PROMO-HUB?"}
        <button type="button" id="auth-switch" class="font-bold text-[#143278] underline">${isRegister ? "Sign in" : "Create an account"}</button>
      </p>
      <p class="text-[10px] text-slate-400 text-center">Your account is securely managed by Supabase.</p>
    </form>`);
  $("auth-switch")?.addEventListener("click", () => { mode = isRegister ? "signin" : "register"; renderAuthModal(); });
  $("promohub-auth-form")?.addEventListener("submit", submitAuth);
}

async function submitAuth(event) {
  event.preventDefault();
  if (busy) return;
  const errorBox = $("auth-error");
  const submit = $("auth-submit");
  const email = $("auth-email")?.value.trim();
  const password = $("auth-password")?.value || "";
  busy = true;
  submit.disabled = true;
  submit.textContent = "Please wait...";
  errorBox.classList.add("hidden");
  try {
    if (mode === "register") {
      const fullName = $("auth-full-name")?.value.trim();
      const phone = $("auth-phone")?.value.trim();
      const result = await authApi.register({ email, password, fullName, phone });
      if (result.session && result.user) {
        setAccount(result.user);
        window.closeModal();
        notify("Your PROMO-HUB account has been created.");
      } else {
        errorBox.textContent = "Account created. Check your email for the confirmation link, then sign in.";
        errorBox.classList.remove("hidden");
        submit.disabled = false;
        submit.textContent = "Create account";
      }
    } else {
      const result = await authApi.signIn({ email, password });
      setAccount(result.user);
      window.closeModal();
      notify("You are now signed in.");
    }
  } catch (error) {
    errorBox.textContent = error.message || "We could not complete your request. Please try again.";
    errorBox.classList.remove("hidden");
    submit.disabled = false;
    submit.textContent = mode === "register" ? "Create account" : "Sign in";
  } finally {
    busy = false;
  }
}

window.openAuthModal = () => { mode = "signin"; renderAuthModal(); };
window.PROMOHUB_SIGN_OUT = async () => {
  try { await authApi.signOut(); setAccount(null); notify("You have signed out."); }
  catch (error) { notify(error.message || "Could not sign out.", "error"); }
};

const initializeAuth = async () => {
  try { setAccount(await authApi.currentUser()); }
  catch { setAccount(null); }
};
initializeAuth();
