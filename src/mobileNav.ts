// On a phone the full menu pushed each page's own content below the fold; it folds behind a Menu button there.
// Without JavaScript the class is never set, so every link stays visible.
export const MOBILE_NAV_STYLES = `
header.site button.menu { display: none; font: inherit; font-size: .93rem; padding: .3rem .7rem; border: 1px solid var(--rule); border-radius: 4px; background: transparent; color: var(--ink-2); cursor: pointer; }
@media (max-width: 560px) {
  header.site.folds { flex-wrap: nowrap; margin-bottom: 1.5rem; }
  header.site.folds nav { margin-left: auto; justify-content: flex-end; }
  header.site.folds button.menu { display: inline-block; }
  header.site.folds:not(.open) nav .pages, header.site.folds:not(.open) nav .account > :not(.try) { display: none; }
  header.site.folds.open { flex-wrap: wrap; }
  header.site.folds.open nav { margin-left: 0; justify-content: flex-start; }
}`;

export const MOBILE_NAV_BUTTON = '<button type="button" class="menu" aria-expanded="false">Menu</button>';

export const MOBILE_NAV_SCRIPT = `<script>(function(){var h=document.querySelector('header.site'),b=h&&h.querySelector('button.menu');if(!b)return;h.classList.add('folds');b.addEventListener('click',function(){var o=h.classList.toggle('open');b.setAttribute('aria-expanded',String(o));b.textContent=o?'Close':'Menu';});})();</script>`;
