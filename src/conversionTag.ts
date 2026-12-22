export interface Conversion { name: 'signup' | 'purchase' | 'lead'; props: Record<string, string>; once: string }

// Sent from the visitor's own page, so FetchedBy ties the goal to their session and where it came from.
// The tracker is deferred and runs before DOMContentLoaded; sessionStorage keeps a refresh from counting twice.
export function conversionScript(c: Conversion): string {
  const key = JSON.stringify(`fb-goal:${c.once}`);
  return `<script>document.addEventListener('DOMContentLoaded',function(){try{if(sessionStorage.getItem(${key}))return;sessionStorage.setItem(${key},'1')}catch(e){}window.fetchedby&&window.fetchedby.track(${JSON.stringify(c.name)},${JSON.stringify(c.props)})})</script>`;
}
