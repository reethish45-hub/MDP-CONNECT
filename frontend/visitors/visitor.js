if (location.pathname === '/') {
  const oldLinks = { '#campus': '/campus', '#city': '/lucknow', '#portal': '/signin#portal', '#support': '/signin#support' };
  if (Object.hasOwn(oldLinks, location.hash)) location.replace(oldLinks[location.hash]);
}

const visitorFrame = document.querySelector('.visitor-frame');
if (visitorFrame) {
  let observer;
  const resizeGuide = () => {
    observer?.disconnect();
    const body = visitorFrame.contentDocument?.body;
    if (!body) return;
    const resize = () => { visitorFrame.style.height = Math.max(340, Math.ceil(body.getBoundingClientRect().height) + 4) + 'px'; };
    observer = new ResizeObserver(resize);
    observer.observe(body);
    resize();
  };
  visitorFrame.addEventListener('load', resizeGuide);
  if (visitorFrame.contentDocument?.readyState === 'complete' && visitorFrame.contentWindow.location.pathname !== 'blank') resizeGuide();
}

const filmButton = document.querySelector('.film-toggle');
if (filmButton) {
  const film = document.querySelector('.campus-film');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  function setFilmPaused(paused) {
    film.classList.toggle('paused', paused);
    filmButton.textContent = paused ? 'Play campus slideshow' : 'Pause campus slideshow';
  }
  setFilmPaused(motion.matches);
  filmButton.hidden = false;
  filmButton.addEventListener('click', () => setFilmPaused(!film.classList.contains('paused')));
  motion.addEventListener('change', () => setFilmPaused(motion.matches));
}
