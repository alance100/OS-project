# Memory Management Simulator

An interactive, zero-dependency browser app for learning how an operating system manages memory.

| Tab | What it simulates |
| --- | --- |
| **Page replacement** | FIFO, LRU, MRU, LFU, Second chance, Clock and Optimal on any reference string. Step through, see frames and reference bits, a cumulative-fault chart, and a fault table for 1 to 7 frames (shows Belady's anomaly). |
| **Paging & TLB** | 16-bit virtual addresses split into page and offset, TLB lookup (LRU or FIFO), page table, LRU frame replacement, and average access time. |
| **Contiguous allocation** | First, Best, Worst and Next fit on 1000 KB. Script requests like `A+200 B- compact`, click blocks to free them, and compare strategies on external fragmentation. |

## Run it

No build step and no install. Either:

- double-click `index.html`, or
- serve the folder: `npx serve .` (or `python -m http.server 8000`) and open the printed URL.

Fonts load from Google Fonts; the app falls back to system fonts when offline.

## Project layout

```
index.html          page markup
css/style.css       all styles (light and dark theme via CSS variables)
js/common.js        shared helpers and the MM module registry
js/replacement.js   page replacement simulator
js/paging.js        paging and TLB simulator
js/allocation.js    contiguous allocation simulator
js/main.js          tab routing, keyboard shortcuts, start-up
```

Each simulator is a plain script that registers itself with `MM.register(name, {init, stop, step})`. To add a page replacement algorithm, add it to the `ALGOS` list and a branch in `simulate()` in `js/replacement.js`.

## Keyboard

Left and right arrow keys step backward and forward in the active tab, and `Space` toggles Play/Pause.

## Deploy on GitHub Pages

Push the repo, then Settings > Pages > Deploy from branch > `main` / root. The app is static, so no workflow is needed.

## License

MIT
