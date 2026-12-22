(() => {
  const tour = document.getElementById('roomTour');
  const stage = document.getElementById('roomStage');
  const world = document.getElementById('roomWorld');
  if (!tour || !stage || !world) return;

  const header = document.getElementById('topbar');
  const title = document.getElementById('frStationTitle');
  const description = document.getElementById('frStationDescription');
  const label = document.getElementById('frStationLabel');
  const count = document.getElementById('frProgressCount');
  const fill = document.getElementById('frProgressFill');
  const mobileLabel = document.getElementById('frMobileStation');
  const previous = document.getElementById('frCameraPrevious');
  const next = document.getElementById('frCameraNext');
  const detail = document.getElementById('frRoomDetail');
  const detailClose = document.getElementById('frDetailClose');
  const laptopOff = document.getElementById('frScreenOff');
  const laptopOn = document.getElementById('frScreenOn');
  const laptopPower = document.getElementById('frLaptopPower');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mediaTouch = window.matchMedia('(pointer: coarse)');

  const stations = [
    {
      label: '01 / PINTU MASUK',
      short: 'PINTU MASUK',
      title: 'Selamat datang di ruang Frezen.',
      description: 'Masuk dari pintu. Kamera akan bergerak mengikuti jalur ruangan sampai ke meja kerja.'
    },
    {
      label: '02 / LEMARI PAKAIAN',
      short: 'LEMARI',
      title: 'Satu tempat untuk semua kontrol.',
      description: 'Berhenti di area lemari untuk mengenal fungsi utama Frezen dan sistem workspace privat.'
    },
    {
      label: '03 / KASUR',
      short: 'RUANG IDE',
      title: 'Beri ruang untuk ide berikutnya.',
      description: 'Area jeda untuk menata inspirasi sebelum kembali membangun dan bereksperimen.'
    },
    {
      label: '04 / MEJA KERJA',
      short: 'MEJA KERJA',
      title: 'Semua dimulai dari meja kerja.',
      description: 'Laptop Frezen berada di sini. Nyalakan layarnya untuk membuka Script atau Pixel Lab.'
    }
  ];

  const cameraPath = [
    { x: 255, y: 172, z: 180, yaw: -8, pitch: 3 },
    { x: 105, y: 164, z: -330, yaw: -48, pitch: 2 },
    { x: -72, y: 164, z: -535, yaw: 38, pitch: 3 },
    { x: 74, y: 156, z: -825, yaw: -23, pitch: 2 }
  ];

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t);
  let touchMode = mediaTouch.matches || window.innerWidth <= 760;
  let activeStation = -1;
  let frame = 0;
  let pendingProgress = 0;

  const applyCamera = (progress, animate) => {
    const scaled = clamp(progress, 0, 1) * (cameraPath.length - 1);
    const index = Math.min(cameraPath.length - 2, Math.floor(scaled));
    const blend = smooth(scaled - index);
    const a = cameraPath[index];
    const b = cameraPath[index + 1];
    const pose = {
      x: lerp(a.x, b.x, blend),
      y: lerp(a.y, b.y, blend),
      z: lerp(a.z, b.z, blend),
      yaw: lerp(a.yaw, b.yaw, blend),
      pitch: lerp(a.pitch, b.pitch, blend)
    };
    world.classList.toggle('is-scroll-driven', !animate);
    world.style.transform =
      'rotateX(' + (-pose.pitch) + 'deg) rotateY(' + (-pose.yaw) + 'deg) ' +
      'translate3d(' + (-pose.x) + 'px,' + (-pose.y) + 'px,' + (-pose.z) + 'px)';

    const stationIndex = clamp(Math.round(progress * (stations.length - 1)), 0, stations.length - 1);
    updateStation(stationIndex, progress);
  };

  const updateStation = (index, progress) => {
    const station = stations[index];
    if (index !== activeStation) {
      activeStation = index;
      label.textContent = station.label;
      title.textContent = station.title;
      description.textContent = station.description;
      mobileLabel.textContent = station.short;
      document.querySelectorAll('[data-room-stop]').forEach((button) => {
        if (Number(button.dataset.roomStop) === index) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
      });
    }
    count.innerHTML = String(index + 1).padStart(2, '0') + ' <i>/</i> 04';
    fill.style.width = (clamp(progress, 0, 1) * 100) + '%';
    if (previous) previous.disabled = index === 0;
    if (next) next.disabled = index === stations.length - 1;
  };

  const currentScrollProgress = () => {
    const start = tour.offsetTop - (header ? header.offsetHeight : 0);
    const distance = Math.max(1, tour.offsetHeight - stage.clientHeight);
    return clamp((window.scrollY - start) / distance, 0, 1);
  };

  const updateFromScroll = () => {
    if (touchMode) return;
    pendingProgress = currentScrollProgress();
    if (frame) return;
    frame = window.requestAnimationFrame(() => {
      frame = 0;
      applyCamera(pendingProgress, false);
    });
  };

  const closeDetail = () => {
    detail.hidden = true;
    detail.querySelectorAll('[data-room-panel]').forEach((view) => { view.hidden = true; });
  };

  const openDetail = (name) => {
    closeDetail();
    const view = detail.querySelector('[data-room-panel="' + name + '"]');
    if (!view) return;
    detail.hidden = false;
    view.hidden = false;
    detailClose.focus({ preventScroll: true });
  };

  const setLaptopPower = (enabled) => {
    laptopOff.hidden = enabled;
    laptopOn.hidden = !enabled;
    if (laptopPower) laptopPower.setAttribute('aria-pressed', String(enabled));
  };

  const goToStation = (index, action) => {
    const target = clamp(index, 0, stations.length - 1);
    closeDetail();
    if (touchMode) {
      applyCamera(target / (stations.length - 1), true);
      if (typeof action === 'function') action();
      return;
    }
    const start = tour.offsetTop - (header ? header.offsetHeight : 0);
    const distance = Math.max(1, tour.offsetHeight - stage.clientHeight);
    window.scrollTo({
      top: Math.max(0, start + distance * (target / (stations.length - 1))),
      behavior: reduceMotion ? 'auto' : 'smooth'
    });
    if (typeof action === 'function') window.setTimeout(action, reduceMotion ? 0 : 420);
  };

  document.querySelectorAll('[data-room-stop]').forEach((button) => {
    button.addEventListener('click', () => goToStation(Number(button.dataset.roomStop)));
  });

  document.querySelectorAll('[data-room-action]').forEach((button) => {
    button.addEventListener('click', () => {
      const action = button.dataset.roomAction;
      if (action === 'wardrobe') goToStation(1, () => openDetail('wardrobe'));
      if (action === 'bed') goToStation(2, () => openDetail('bed'));
      if (action === 'desk') goToStation(3, () => setLaptopPower(true));
    });
  });

  if (previous) previous.addEventListener('click', () => goToStation(activeStation - 1));
  if (next) next.addEventListener('click', () => goToStation(activeStation + 1));
  if (detailClose) detailClose.addEventListener('click', closeDetail);
  if (laptopPower) laptopPower.addEventListener('click', () => setLaptopPower(true));

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !detail.hidden) closeDetail();
  });

  const updateInputMode = () => {
    touchMode = mediaTouch.matches || window.innerWidth <= 760;
    if (touchMode) applyCamera(activeStation < 0 ? 0 : activeStation / (stations.length - 1), true);
    else updateFromScroll();
  };
  window.addEventListener('scroll', updateFromScroll, { passive: true });
  window.addEventListener('resize', updateInputMode, { passive: true });
  if (mediaTouch.addEventListener) mediaTouch.addEventListener('change', updateInputMode);

  if (touchMode) applyCamera(0, true);
  else applyCamera(currentScrollProgress(), false);
})();