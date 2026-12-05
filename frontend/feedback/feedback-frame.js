function frame(content) {
  const nav = guest() ? participantNav : officerNav;
  const links = nav.map(([id, label]) =>
    `<a href="#${id}" class="${view === id ? 'active' : ''}" ${view === id ? 'aria-current="page"' : ''}>${label}</a>`).join('');
  return `<header class="hub-inner-bar"><nav aria-label="Feedback & Support sections">${links}</nav><div class="header-actions">${notificationButton()}<button class="account-button" data-action="more" aria-label="Account and alert settings">${icon('user')}</button></div></header><main class="main ${guest()?'guest-service':'officer-service'}">${content}${footer()}</main>`;
}
