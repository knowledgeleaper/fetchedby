import { BUY_FORM_STYLES } from './buyPage.ts';
import { publicPage, type PublicPageLinks } from './publicPage.ts';

export function renderAccountSetupPage(links: PublicPageLinks): string {
  const body = `
<h1>Set your email and password</h1>
<p class="lede">You signed in with your API token. Choose an email and password for the dashboard: from now on you sign in with those, and the token keeps working for the API and MCP.</p>
<form class="buy" id="account-setup">
<label>Email<input type="email" name="email" required autocomplete="email"></label>
<label>Password <small>At least 10 characters</small><input type="password" name="password" required minlength="10" autocomplete="new-password"></label>
<button type="submit">Save and open the dashboard</button>
<p class="error" id="setup-error" role="alert"></p>
</form>
<script>
document.getElementById('account-setup').addEventListener('submit', async function (e) {
  e.preventDefault();
  var f = e.target, out = document.getElementById('setup-error');
  out.textContent = '';
  var res = await fetch('/api/account/setup', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: f.email.value, password: f.password.value }) });
  var data = await res.json().catch(function () { return {}; });
  if (!res.ok) { out.textContent = data.error || 'Something went wrong.'; return; }
  location.href = '/';
});
</script>`;
  return publicPage({
    title: 'Set your password · FetchedBy',
    description: 'Choose an email and password for the FetchedBy dashboard.',
    current: '',
    links,
    head: `<style>${BUY_FORM_STYLES}</style><meta name="robots" content="noindex">`,
    body,
  });
}
