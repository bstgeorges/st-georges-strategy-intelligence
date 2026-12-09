# Public site health: current baseline

The Virtual Officer is the public weekly publication from St Georges Strategy. The homepage leads with the current decision and evidence request. About & Method explains the independent publication and how it reviews source evidence. The six current navigation links are Weekly Brief, Signals, Reg Horizon, Deep Dives, Committee Questions and Archive. The wordmark is Home; About & Method is an explicit homepage action and is available in the footer. This is the current release baseline, not the historical landing-page restore checklist.

- Keep `/regulatory-horizon/` a live, standalone reader destination, with its own dated frozen copies. Do not redirect it to `/archive/`. Archive covers historical editions, not the current regulatory working surface.
- Compare the release marker and visible edition across live routes, including the plain canonical URL. A matching release marker does not exercise client-side controls.
- Look for YAML only in raw HTML body content and the visible page. A crawler or Markdown export may serialise legitimate head metadata as YAML above the extracted body; that wrapper alone is not a production leak.
- Test Horizon under normal browser security: confirm the layout, the rolling UTC date, and that the 30-day, authority and stage controls actually change the rows. A no-script or failed-script load should show a labelled edition snapshot, not dead controls. A rolling count may differ from the frozen count.
- Keep exact release verification, browser checks and the dated archive proof separate. A passing draft check is not a live deployment.
