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
