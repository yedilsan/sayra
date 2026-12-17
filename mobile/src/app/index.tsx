/**
 * `/` has no screen of its own. The root layout guards it off, so the stack always
 * falls back to the first screen the user may see: (auth) when signed out, the
 * onboarding step, or the tabs. A `<Redirect>` here used to do that job, but when the
 * stack fell back to `/` from a protected URL (a reload on /aac after the session
 * ended, say) the redirect was lost and the page stayed blank.
 */
export default function Index() {
  return null;
}
