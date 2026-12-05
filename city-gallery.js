const cityPhotoData = {
  'Bara Imambara': ['bara-imambara', 'Bara_Imambara_Lucknow_Uttar_Pradesh.jpg', 'Nknarendra039', '4.0'],
  'Rumi Darwaza': ['rumi-darwaza', 'Rumi_Darwaza_view_from_Bara_Imambara_,_Lucknow.jpg', 'Harvinder Chandigarh', '4.0'],
  'British Residency': ['british-residency', 'The_Residency,_Lucknow,_Uttar_Pradesh.jpg', 'Antara Sarkar', '3.0'],
  'Ambedkar Memorial Park': ['ambedkar-park', 'Ambedkar_park,_Lucknow_1.jpg', 'Harshvardhansonkar', '3.0']
};
const cityGuideGallery = document.createElement('section');
cityGuideGallery.className = 'city-gallery';
cityGuideGallery.innerHTML = '<h2>See Lucknow before you go</h2><div class="landmark-photos">' + Object.entries(cityPhotoData).map(([name, [image]]) =>
  `<button type="button" data-landmark="${image}"><img src="/city/photos/${image}.jpg" alt="" loading="lazy"><span>${name}</span></button>`).join('') +
  '</div><details><summary>Photo credits</summary><p>Images cropped to fit.</p><ul>' + Object.entries(cityPhotoData).map(([name, [, file, author, license]]) =>
    `<li><a href="https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}" target="_blank" rel="noopener">${name}</a> by ${author}, <a href="https://creativecommons.org/licenses/by-sa/${license}/" target="_blank" rel="noopener">CC BY-SA ${license}</a></li>`).join('') + '</ul></details>';
$('nav').before(cityGuideGallery);
const originalCityDetail = detail;
detail = function (id) {
  originalCityDetail(id);
  const match = cityPhotoData[data.find(item => item.id === id)?.name];
  if (!match) return;
  const photo = document.createElement('img');
  photo.src = '/city/photos/' + match[0] + '.jpg';
  photo.alt = data.find(item => item.id === id).name;
  photo.className = 'city-detail-photo';
  $('panel').querySelector('.card')?.prepend(photo);
};
cityGuideGallery.querySelectorAll('[data-landmark]').forEach(button => {
  button.addEventListener('click', () => {
    const match = data.find(item => cityPhotoData[item.name]?.[0] === button.dataset.landmark);
    if (!match) return;
    choose(match.cat);
    detail(match.id);
    const panel = $('panel');
    panel.tabIndex = -1;
    panel.focus();
    panel.scrollIntoView({block:'nearest'});
  });
});

