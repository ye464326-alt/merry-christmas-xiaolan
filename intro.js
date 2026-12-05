const BUILD_START = 4.85;
const BUILD_DURATION = 3.65;
const STAR_DURATION = 1.38;
const DISSOLVE_AT = 3.72;
const lineDelays = [0.24, 1.34, 2.14];
const clamp = value => Math.min(1, Math.max(0, value));
const ease = value => value * value * (3 - 2 * value);

export function createIntro({ reducedMotion, playMusic, onReplay, onDust, onBurst, onFinish }) {
  const overlay = document.querySelector('#intro');
  const gate = document.querySelector('#intro-light');
  const skip = document.querySelector('#intro-skip');
  const note = document.querySelector('#intro-note');
  const lines = Array.from(note.children);
  const scene = document.querySelector('#scene');
  const replay = document.querySelector('#intro-replay');
  const frame = { phase: 'gate', progress: 0, star: -1, elapsed: 0 };
  let startedAt;
  let dustReleased = false;
  let starReleased = false;

  function setPhase(phase) {
    frame.phase = overlay.dataset.phase = phase;
    document.body.classList.toggle('intro-active', phase !== 'done');
  }

  function finish(focus) {
    setPhase('done');
    frame.progress = 1;
    frame.star = 1;
    overlay.hidden = true;
    scene.inert = false;
    if (focus) onFinish();
  }

  function begin() {
    scene.inert = true;
    overlay.hidden = false;
    gate.hidden = true;
    note.hidden = false;
    skip.focus({ preventScroll: true });
    startedAt = performance.now();
    frame.elapsed = frame.progress = 0;
    frame.star = -1;
    dustReleased = starReleased = false;
    setPhase('words');
    lines.forEach(line => line.style.opacity = '0');
    note.style.removeProperty('--dispersion');
    overlay.style.removeProperty('--cover');
    playMusic();
  }

  gate.addEventListener('click', begin);
  skip.addEventListener('click', () => finish(true));
  replay.addEventListener('click', () => {
    document.querySelector('#settings').close();
    onReplay();
    begin();
  });

  if (new URLSearchParams(location.search).get('skipIntro') === '1') finish(false);
  else {
    setPhase('gate');
    scene.inert = true;
  }

  function update(now) {
    if (frame.phase === 'done' || frame.phase === 'gate') return frame;
    const elapsed = frame.elapsed = Math.max(0, (now - startedAt) / 1000);
    if (elapsed >= BUILD_START + BUILD_DURATION + STAR_DURATION) {
      finish(true);
      return frame;
    }
    const dissolve = ease(clamp((elapsed - DISSOLVE_AT) / 1.04));
    if (elapsed < BUILD_START) {
      const motion = reducedMotion.matches ? 0 : 1;
      for (let i = 0; i < lines.length; i++) {
        const reveal = ease(clamp((elapsed - lineDelays[i]) / 0.78));
        lines[i].style.opacity = reveal * (1 - dissolve);
        lines[i].style.transform = 'translateY(' + (1 - reveal) * 12 * motion + 'px)';
      }
      note.style.setProperty('--dispersion', dissolve * 5 * motion + 'px');
      if (!dustReleased && elapsed >= DISSOLVE_AT) {
        dustReleased = true;
        if (!reducedMotion.matches) onDust(lines);
      }
      overlay.style.setProperty('--cover', 1 - ease(clamp((elapsed - 4.34) / 0.75)));
      return frame;
    }

    if (frame.phase === 'words') {
      note.hidden = true;
      overlay.style.setProperty('--cover', '0');
      setPhase('spiral');
    }
    frame.progress = clamp((elapsed - BUILD_START) / BUILD_DURATION);
    if (frame.progress >= 1) {
      setPhase('star');
      frame.star = clamp((elapsed - BUILD_START - BUILD_DURATION) / STAR_DURATION);
      if (!starReleased) {
        starReleased = true;
        onBurst();
      }
    }
    return frame;
  }

  return { frame, update };
}
