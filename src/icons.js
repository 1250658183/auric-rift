const paths={
  mark:'M12 22L5 13A8 8 0 1 1 19 13L12 22 M15 9a3 3 0 1 0-6 0 3 3 0 0 0 6 0',
  gear:'M10 2h4l1 2 3 1 2 1 2 4-2 2 2 2-2 4-3 1-2 1-1 2h-4l-1-2-3-1-2-1-2-4 2-2-2-2 2-4 2-1 3-1z M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  pen:'M3 21l4-1L21 6l-3-3L4 17z M15 6l3 3',
  volume:'M3 10h4l6-6v16l-6-6H3z M16 9q3 3 0 6m3-9q6 6 0 12',
  muted:'M3 10h4l6-6v16l-6-6H3z M16 10l5 5m0-5-5 5',
  expand:'M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5',
  team:'M2 20v-1a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v1z M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M16 4a3.5 3.5 0 0 1 0 7 M17 14q5 1 5 6h-3',
  enter:'M11 8V4h9v16h-9v-4 M2 12h13l-4-4m4 4-4 4',
  solo:'M2 18L12 3l10 15-10-4z M12 14v7',
  next:'M8 5l7 7-7 7',
  net:'M4 19v-3m5 3v-7m5 7V8m5 11V4',
  record:'M7 3h10v6q0 5-5 6-5-1-5-6z M7 6H3q0 6 5 6m9-6h4q0 6-5 6 M12 15v5m-4 1h8',
  book:'M3 4q5-1 9 2 4-3 9-2v15q-5-1-9 2-4-3-9-2z M12 6v14',
  keys:'M2 5h20v14H2z M5 9h1m3 0h1m3 0h1m3 0h1 M5 12h1m3 0h1m3 0h1m3 0h1 M8 16h8',
  close:'M5 5l14 14M5 19L19 5',
  plus:'M4 12h16M12 4v16',
  copy:'M8 8h12v13H8z M15 5V3H4v13h1',
  shield:'M4 6l8-3 8 3v6q0 6-8 10-8-4-8-10z',
  heal:'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  pause:'M7 5h3v14H7z M14 5h3v14h-3z',
  dash:'M3 6l6 6-6 6m6-12 6 6-6 6m6-12 6 6-6 6',
  chain:'M13 2L5 14h6l-1 8 9-13h-7z',
  blade:'M3 21l7-7 M6 12l6 6M8 13L17 4l5-2-2 5-9 9',
  flame:'M13 2C7 7 14 9 7 12L5 8Q-1 19 11 22Q26 20 17 7L16 11Q18 5 13 2z M12 14q5 5 0 7-5-1 0-7',
  focus:'M12 4a8 8 0 1 0 .01 0M12 1v6m0 10v6M1 12h6m10 0h6 M11 12h2',
  aim:'M20 12a8 8 0 1 0-16 0 8 8 0 1 0 16 0M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  jump:'M4 13l8-9 8 9m-16 7 8-9 8 9',
  swap:'M3 8h17l-4-4m5 12H4l4 4',
  reload:'M4 10a8 8 0 1 1 2 8M4 4v6h6',
  done:'M3 12l6 6L21 5',
  gem:'M2 10l5-6h10l5 6-10 11z M2 10h20 M12 4l-4 6 4 11 4-11z'
}
export const icon=k=>'<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" fill="none" aria-hidden="true"><path d="'+(paths[k]||paths.gem)+'"/></svg>'
export function decorate(){for(const el of document.querySelectorAll('[data-ico]'))el.innerHTML=icon(el.dataset.ico)}
export const skillIcon=['chain','shield','blade']
export const boonIcons=['chain','flame','dash','jump','focus','shield','gem','reload','blade','team','aim','heal',
  'gem','chain','team','aim','flame','reload','dash','focus','chain','shield','flame','blade','dash',
  'focus','reload','flame','flame','gem','heal','aim','reload','dash','chain','gem']
