# Browser reliability

- Realtime playback uses one lazily created native AudioContext; resumes originate from user input, not the render loop.
- Retain the sampler-owned connection graph through pedal release and voice cleanup.
- Standard piano, sheet and orchestra views share a WebGL context. A switch between standard and photoreal can still intentionally release one context.
- Do not fetch the original service's hand models from a domain without permission/CORS. Supply licensed compatible hand assets using VITE_HANDS_MODEL_URL (base URL including trailing slash). Hands are unavailable in the fork until configured.
- HTML is revalidated; fingerprinted JS is immutable. If an old tab requests a missing chunk, save and reload rather than losing unsaved work.
