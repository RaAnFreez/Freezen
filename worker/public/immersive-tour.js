import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";

(() => {
  "use strict";

  const canvas = document.getElementById("tourScene");
  const fallback = document.getElementById("tourCanvasFallback");
  const loaderPanel = document.getElementById("assetLoader");
  const loaderTitle = document.getElementById("assetLoaderTitle");
  const loaderDetail = document.getElementById("assetLoaderDetail");
  const loaderCount = document.getElementById("assetLoaderCount");
  const introProgress = document.getElementById("introProgress");
  const introPhase = document.getElementById("introPhase");
  const introPercent = document.getElementById("introPercent");
  const introProgressFill = document.getElementById("introProgressFill");
  const introSkip = document.getElementById("introSkip");
  const header = document.getElementById("tourHeader");
  const detailPanel = document.getElementById("tourDetailPanel");
  const detailClose = document.getElementById("detailPanelClose");
  const cameraPrevious = document.getElementById("tourPrevious");
  const cameraNext = document.getElementById("tourNext");
  const freeOrbitButton = document.getElementById("tourFreeOrbit");
  const returnButton = document.getElementById("tourReturn");
  const chapterRail = document.getElementById("chapterRail");
  const progressIndex = document.getElementById("tourProgressIndex");
  const progressLabel = document.getElementById("tourProgressLabel");
  const progressFill = document.getElementById("tourProgressFill");
  const menuToggle = document.getElementById("tourMenuToggle");
  const mobileMenu = document.getElementById("tourMobileMenu");

  const INTRO_DURATION = 7.2;
  const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TOUCH_MODE = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 760;
  const SKIP_INTRO = new URLSearchParams(window.location.search).get("skipIntro") === "1";
  const ASSET_BASE = "https://dl.polyhaven.org/file/ph-assets/";

  const ASSETS = {
    bed: ASSET_BASE + "Models/gltf/1k/vintage_day_bed/vintage_day_bed_1k.gltf",
    wardrobe: ASSET_BASE + "Models/gltf/1k/drawer_cabinet/drawer_cabinet_1k.gltf",
    desk: ASSET_BASE + "Models/gltf/1k/metal_office_desk/metal_office_desk_1k.gltf",
    laptop: ASSET_BASE + "Models/gltf/1k/classic_laptop/classic_laptop_1k.gltf",
    plant: ASSET_BASE + "Models/gltf/1k/potted_plant_01/potted_plant_01_1k.gltf",
    chair: ASSET_BASE + "Models/gltf/1k/SchoolChair_01/SchoolChair_01_1k.gltf"
  };

  const chapters = Array.from(document.querySelectorAll(".sw-chapter"));
  const chapterNames = ["ENTRY", "WARDROBE FRONT", "TURN TO BED", "LAPTOP"];
  const panelNodes = Array.from(document.querySelectorAll("[data-panel-content]"));
  const hotspots = Array.from(document.querySelectorAll("[data-hotspot]"));
  const sceneAnchors = {};
  let scene, camera, renderer, controls, composer, bokehPass;
  let useComposer = false;
  let roomRoot, wallRoot, floor, ceiling, blueprintPlane, blueprintTexture, blueprintCanvas, blueprintContext;
  let wallPivots = [];
  let moodLights = {};
  let materials = {};
  let assetGroups = {};
  let focusPoints = {};
  let laptopScreenMaterials = [];
  let freeOrbit = false;
  let introTime = 0;
  let introStartTime = performance.now();
  let introFinished = false;
  let assetsLoaded = 0;
  let assetFailures = 0;
  let renderFrame = 0;
  let previousTime = 0;
  let activeChapter = -1;
  let pendingScroll = false;
  let scrollProgress = 0;
  let currentMood = null;
  let screenIsOn = false;
  let introStarted = false;
  let resizeObserver = null;
  let introPositionCurve = null;
  let introTargetCurve = null;
  let furnitureReady = false;
  let uiInitialized = false;
  let tourStarted = false;
  let savedOrbitScroll = 0;
  const loader = new GLTFLoader();
  const textureLoader = new THREE.TextureLoader();
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const screenTexture = createLaptopScreenTexture();

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (a, b, t) => {
    const x = clamp((t - a) / (b - a), 0, 1);
    return x * x * (3 - 2 * x);
  };
  const easeOutBackBotanical = (t) => {
    const c1 = 1.35;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };
  const easeFold = (t) => {
    const x = clamp(t, 0, 1);
    return 1 - Math.pow(1 - x, 3);
  };

  function createLaptopScreenTexture() {
    const c = document.createElement("canvas");
    c.width = 768;
    c.height = 512;
    const ctx = c.getContext("2d");
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    texture.userData.canvas = c;
    texture.userData.context = ctx;
    texture.userData.powered = false;
    drawLaptopScreen(texture, false);
    return texture;
  }

  function drawLaptopScreen(texture, powered) {
    const c = texture.userData.canvas;
    const ctx = texture.userData.context;
    const w = c.width;
    const h = c.height;
    ctx.clearRect(0, 0, w, h);
    if (!powered) {
      ctx.fillStyle = "#070c10";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "rgba(215,185,120,.65)";
      ctx.beginPath();
      ctx.arc(w * .5, h * .52, 5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, "#172d36");
      bg.addColorStop(1, "#09151c");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#d9be82";
      ctx.fillRect(0, 0, w, 62);
      ctx.fillStyle = "#17252a";
      ctx.font = "700 26px Manrope, sans-serif";
      ctx.fillText("FREZEN", 30, 39);
      ctx.fillStyle = "#5a6f70";
      ctx.font = "600 13px DM Sans, sans-serif";
      ctx.fillText("CONTROL SYSTEM V3", 150, 38);
      ctx.fillStyle = "#dce4db";
      ctx.font = "600 29px Manrope, sans-serif";
      ctx.fillText("Workspace", 36, 139);
      ctx.fillStyle = "#92a69f";
      ctx.font = "16px DM Sans, sans-serif";
      ctx.fillText("Pilih ruang kerja untuk melanjutkan.", 38, 174);
      drawScreenCard(ctx, 36, 215, 330, 205, "SCRIPT", "Lisensi dan pengelolaan script", "#d7b978");
      drawScreenCard(ctx, 400, 215, 330, 205, "PIXEL LAB", "Pembuatan aset visual game", "#9bb8a1");
      ctx.fillStyle = "rgba(255,255,255,.42)";
      ctx.font = "11px DM Sans, sans-serif";
      ctx.fillText("FREZEN.MY.ID", 37, 477);
    }
    texture.userData.powered = powered;
    texture.needsUpdate = true;
  }

  function drawScreenCard(ctx, x, y, w, h, title, subtitle, color) {
    ctx.fillStyle = "rgba(235,240,229,.075)";
    roundRect(ctx, x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = "rgba(220,230,218,.18)";
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, h, 16);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillRect(x + 22, y + 23, 5, h - 46);
    ctx.fillStyle = "#f0f1e9";
    ctx.font = "700 23px Manrope, sans-serif";
    ctx.fillText(title, x + 46, y + 78);
    ctx.fillStyle = "#9fb0a9";
    ctx.font = "14px DM Sans, sans-serif";
    ctx.fillText(subtitle, x + 46, y + 111);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 46, y + 151);
    ctx.lineTo(x + 95, y + 151);
    ctx.stroke();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function createRenderer() {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !TOUCH_MODE,
      alpha: false,
      powerPreference: "high-performance",
      stencil: false,
      depth: true
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, TOUCH_MODE ? 1.2 : 1.55));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.info.autoReset = true;
  }

  function createScene() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color("#9aa7a5");
    scene.fog = new THREE.Fog("#aab6b3", 7, 15);
    camera = new THREE.PerspectiveCamera(39, window.innerWidth / window.innerHeight, .05, 40);
    camera.position.set(0, 7.4, .4);
    camera.lookAt(0, 0, 0);
    introPositionCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0,7.4,.4),new THREE.Vector3(-.25,5.25,1.25),new THREE.Vector3(.12,3.25,2),new THREE.Vector3(1.08,1.62,2.88)],false,"centripetal",.5);
    introTargetCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0,0,0),new THREE.Vector3(0,.1,-.35),new THREE.Vector3(.1,.55,-.7),new THREE.Vector3(.05,.95,-.6)],false,"centripetal",.5);

    roomRoot = new THREE.Group();
    roomRoot.name = "FrezenRoom";
    scene.add(roomRoot);

    const hemi = new THREE.HemisphereLight("#e8eee6", "#443a31", 1.55);
    scene.add(hemi);
    const ambient = new THREE.AmbientLight("#f0e5d0", .28);
    scene.add(ambient);

    const sun = new THREE.DirectionalLight("#ffe3b8", 2.1);
    sun.position.set(-3.8, 5.5, 3.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(TOUCH_MODE ? 768 : 1536, TOUCH_MODE ? 768 : 1536);
    sun.shadow.camera.left = -4;
    sun.shadow.camera.right = 4;
    sun.shadow.camera.top = 5;
    sun.shadow.camera.bottom = -5;
    sun.shadow.bias = -.00012;
    sun.shadow.normalBias = .035;
    sun.shadow.radius = TOUCH_MODE ? 3 : 4;
    sun.target.position.set(0, 0, -0.6);
    scene.add(sun, sun.target);

    const windowLight = new THREE.PointLight("#f3d7a6", 1.25, 4.5, 2);
    windowLight.position.set(-1.2, 2.1, 1.4);
    scene.add(windowLight);
    const deskLamp = new THREE.PointLight("#f6cb87", .35, 2.8, 2);
    deskLamp.position.set(.55, 1.45, -1.35);
    scene.add(deskLamp);

    moodLights = { hemi, ambient, sun, windowLight, deskLamp };
    buildRoom();
    buildBlueprint();
    createOrbit();
    if (!TOUCH_MODE) createDepthOfField();
    createHotspots();
    loadRoomTextures();
    loadEnvironment();
    loadFurniture();
  }

  function createRoomMaterial(color, roughness) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, side: THREE.DoubleSide });
  }

  function addBox(parent, size, position, material, name) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), material);
    mesh.position.set(position[0], position[1], position[2]);
    mesh.name = name || "RoomMesh";
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function makeOrigamiPivot(name, axis, length, height, thickness, position, startAngle) {
    const hinge = new THREE.Group();
    hinge.name = name;
    hinge.position.set(position[0], position[1], position[2]);
    const wallMaterial = createRoomMaterial("#c9c2b2", .95);
    const geometry = axis === "x" ? new THREE.BoxGeometry(length, height, thickness) : new THREE.BoxGeometry(thickness, height, length);
    const panel = new THREE.Mesh(geometry, wallMaterial);
    panel.position.set(0, height * .5, 0);
    panel.castShadow = true;
    panel.receiveShadow = true;
    hinge.add(panel);
    if (axis === "x") hinge.rotation.x = startAngle;
    else hinge.rotation.z = startAngle;
    roomRoot.add(hinge);
    wallPivots.push({ hinge, axis, startAngle, material: wallMaterial, panel });
    return hinge;
  }

  function buildRoom() {
    const floorMaterial = createRoomMaterial("#9a866b", .82);
    floor = new THREE.Mesh(new THREE.PlaneGeometry(3, 4), floorMaterial);
    floor.name = "3m x 4m Floor";
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, 0);
    floor.receiveShadow = true;
    roomRoot.add(floor);
    materials.floor = floorMaterial;

    const back = makeOrigamiPivot("BackWallHinge", "x", 3, 2.65, .12, [0, 0, -2], Math.PI / 2);
    const left = makeOrigamiPivot("LeftWallHinge", "z", 4, 2.65, .12, [-1.5, 0, 0], -Math.PI / 2);
    const right = makeOrigamiPivot("RightWallHinge", "z", 4, 2.65, .12, [1.5, 0, 0], Math.PI / 2);
    makeOrigamiPivot("FrontWallLeftHinge", "x", 2.08, 2.65, .12, [-.46, 0, 2], -Math.PI / 2);
    makeOrigamiPivot("FrontWallRightHinge", "x", .1, 2.65, .12, [1.44, 0, 2], -Math.PI / 2);

    wallRoot = new THREE.Group();
    wallRoot.name = "WallDetails";
    wallRoot.visible = false;
    roomRoot.add(wallRoot);

    ceiling = new THREE.Mesh(new THREE.PlaneGeometry(3, 4), createRoomMaterial("#d5d1c7", .98));
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, 2.65, 0);
    ceiling.receiveShadow = true;
    ceiling.visible = false;
    roomRoot.add(ceiling);

    const trim = new THREE.MeshStandardMaterial({ color: "#5d4735", roughness: .68 });
    addBox(wallRoot, [2.9, .08, .04], [0, .055, -1.925], trim, "Back skirting");
    addBox(wallRoot, [.04, .08, 3.9], [-1.425, .055, 0], trim, "Left skirting");
    addBox(wallRoot, [.04, .08, 3.9], [1.425, .055, 0], trim, "Right skirting");

    const windowFrameMat = new THREE.MeshStandardMaterial({ color: "#493c31", roughness: .48 });
    const windowGlass = new THREE.MeshPhysicalMaterial({ color: "#9eb9be", roughness: .12, transmission: .22, transparent: true, opacity: .55, metalness: .12 });
    const win = new THREE.Group();
    win.name = "Window";
    win.position.set(-.82, 1.36, 1.93);
    addBox(win, [.06, .98, .1], [-.49, 0, 0], windowFrameMat, "Window frame left");
    addBox(win, [.06, .98, .1], [.49, 0, 0], windowFrameMat, "Window frame right");
    addBox(win, [1.04, .06, .1], [0, .49, 0], windowFrameMat, "Window frame top");
    addBox(win, [1.04, .06, .1], [0, -.49, 0], windowFrameMat, "Window frame bottom");
    addBox(win, [.92, .9, .025], [0, 0, -.025], windowGlass, "Window glazing");
    addBox(win, [.035, .9, .05], [0, 0, -.045], windowFrameMat, "Window mullion");
    addBox(win, [.92, .035, .05], [0, 0, -.045], windowFrameMat, "Window crossbar");
    wallRoot.add(win);

    const sill = new THREE.MeshStandardMaterial({ color: "#b7a48b", roughness: .7 });
    addBox(wallRoot, [1.22, .07, .2], [-.82, .83, 1.82], sill, "Window sill");

    const doorFrame = new THREE.MeshStandardMaterial({ color: "#4b392d", roughness: .72 });
    addBox(wallRoot, [.08, 2.2, .12], [1.49, 1.1, 1.96], doorFrame, "Door frame right");
    addBox(wallRoot, [.08, 2.2, .12], [.58, 1.1, 1.96], doorFrame, "Door frame left");
    addBox(wallRoot, [.91, .08, .12], [1.035, 2.2, 1.96], doorFrame, "Door frame header");
    const door = new THREE.Group();
    door.name = "EntryDoor";
    door.position.set(1.46, 0, 1.9);
    door.rotation.y = -Math.PI / 3;
    const doorMat = new THREE.MeshStandardMaterial({ color: "#73543d", roughness: .65 });
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(.88, 2.16, .06), doorMat);
    doorLeaf.position.set(-.42, 1.08, 0);
    doorLeaf.castShadow = true;
    door.add(doorLeaf);
    const brass = new THREE.MeshStandardMaterial({ color: "#b99961", metalness: .72, roughness: .28 });
    addBox(door, [.025, .15, .025], [-.08, 1.06, -.04], brass, "Door handle");
    wallRoot.add(door);

    const pictureFrame = new THREE.MeshStandardMaterial({ color: "#785e43", roughness: .5 });
    const pictureCanvas = new THREE.MeshStandardMaterial({ color: "#667c79", roughness: .86 });
    const picture = new THREE.Group();
    picture.position.set(-.28, 1.8, -1.927);
    addBox(picture, [.58, .42, .045], [0, 0, 0], pictureFrame, "Picture frame");
    addBox(picture, [.49, .33, .025], [0, 0, .027], pictureCanvas, "Picture art");
    wallRoot.add(picture);

    const curtainMat = new THREE.MeshStandardMaterial({ color: "#a08d78", roughness: .94, side: THREE.DoubleSide });
    const curtain = new THREE.Mesh(new THREE.PlaneGeometry(.48, 1.06, 5, 8), curtainMat);
    curtain.position.set(-1.46, 1.38, 1.91);
    wallRoot.add(curtain);

    const ceilingLight = new THREE.MeshStandardMaterial({ color: "#fff0d0", emissive: "#f4d49c", emissiveIntensity: .8, roughness: .4 });
    const lightDisc = new THREE.Mesh(new THREE.CircleGeometry(.22, 32), ceilingLight);
    lightDisc.rotation.x = Math.PI / 2;
    lightDisc.position.set(.15, 2.61, -.3);
    roomRoot.add(lightDisc);

    const wallDecor = new THREE.Group();
    wallDecor.position.set(.7, 1.85, -1.92);
    const shelfMat = new THREE.MeshStandardMaterial({ color: "#6f543a", roughness: .68 });
    addBox(wallDecor, [.88, .035, .16], [0, -.24, .1], shelfMat, "Wall shelf");
    for (let i = 0; i < 3; i++) {
      addBox(wallDecor, [.16, .23 + (i % 2) * .06, .11], [-.28 + i * .26, -.11, .09], new THREE.MeshStandardMaterial({ color: i === 1 ? "#8c9b8c" : "#a78f70", roughness: .84 }), "Decor book");
    }
    wallRoot.add(wallDecor);
  }

  function buildBlueprint() {
    blueprintCanvas = document.createElement("canvas");
    blueprintCanvas.width = 768;
    blueprintCanvas.height = 1024;
    blueprintContext = blueprintCanvas.getContext("2d");
    drawFloorplan(1);
    blueprintTexture = new THREE.CanvasTexture(blueprintCanvas);
    blueprintTexture.colorSpace = THREE.SRGBColorSpace;
    blueprintTexture.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({ map: blueprintTexture, transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false });
    blueprintPlane = new THREE.Mesh(new THREE.PlaneGeometry(3, 4), mat);
    blueprintPlane.rotation.x = -Math.PI / 2;
    blueprintPlane.position.y = .012;
    blueprintPlane.name = "1:1 Archival Floorplan";
    roomRoot.add(blueprintPlane);
  }

  function drawFloorplan(reveal) {
    const ctx = blueprintContext;
    const w = blueprintCanvas.width;
    const h = blueprintCanvas.height;
    const margin = 30;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#e9e1d1";
    ctx.fillRect(0, 0, w, h);
    const x = margin;
    const y = margin;
    const rw = w - margin * 2;
    const rh = h - margin * 2;
    const revealWidth = Math.max(0, rw * reveal);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, revealWidth, rh);
    ctx.clip();

    ctx.fillStyle = "rgba(255,255,255,.18)";
    ctx.fillRect(x, y, rw, rh);
    ctx.strokeStyle = "#28363a";
    ctx.lineWidth = 20;
    ctx.strokeRect(x, y, rw, rh);

    ctx.strokeStyle = "#5a7378";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(x + rw * .1, y + rh);
    ctx.lineTo(x + rw * .52, y + rh);
    ctx.stroke();
    ctx.strokeStyle = "#e9e1d1";
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(x + rw * .78, y + rh);
    ctx.lineTo(x + rw * .99, y + rh);
    ctx.stroke();
    ctx.strokeStyle = "#29383b";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x + rw * .78, y + rh, rw * .21, Math.PI, Math.PI * 1.5);
    ctx.stroke();

    ctx.strokeStyle = "#29383b";
    ctx.lineWidth = 8;
    roundRect(ctx, x + rw * .12, y + rh * .22, rw * .45, rh * .52, 30);
    ctx.stroke();
    ctx.fillStyle = "rgba(72,90,91,.12)";
    roundRect(ctx, x + rw * .145, y + rh * .25, rw * .405, rh * .46, 24);
    ctx.fill();
    ctx.strokeStyle = "#46585b";
    ctx.lineWidth = 4;
    roundRect(ctx, x + rw * .17, y + rh * .27, rw * .15, rh * .09, 15);
    ctx.stroke();
    roundRect(ctx, x + rw * .36, y + rh * .27, rw * .15, rh * .09, 15);
    ctx.stroke();

    ctx.strokeStyle = "#29383b";
    ctx.lineWidth = 7;
    ctx.strokeRect(x + rw * .73, y + rh * .39, rw * .18, rh * .34);
    ctx.strokeRect(x + rw * .72, y + rh * .08, rw * .2, rh * .28);
    ctx.strokeStyle = "#9b8060";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + rw * .82, y + rh * .12);
    ctx.lineTo(x + rw * .82, y + rh * .32);
    ctx.stroke();

    ctx.fillStyle = "#26363b";
    ctx.font = "700 28px Manrope, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("KASUR", x + rw * .35, y + rh * .52);
    ctx.fillText("LEMARI", x + rw * .82, y + rh * .57);
    ctx.fillText("MEJA KERJA", x + rw * .82, y + rh * .21);

    ctx.strokeStyle = "#617a72";
    ctx.lineWidth = 5;
    drawPlanPlant(ctx, x + rw * .15, y + rh * .87);
    drawPlanPlant(ctx, x + rw * .88, y + rh * .1);
    ctx.fillStyle = "#35464a";
    ctx.font = "600 17px DM Sans, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("JENDELA", x + rw * .13, y + rh * .97);
    ctx.fillText("PINTU MASUK", x + rw * .72, y + rh * .96);
    ctx.restore();
    blueprintTexture && (blueprintTexture.needsUpdate = true);
  }

  function drawPlanPlant(ctx, cx, cy) {
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * 2 * i) / 6;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * 28, cy + Math.sin(a) * 28, 12, 25, a, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function loadRoomTextures() {
    const floorBase = ASSET_BASE + "Textures/jpg/1k/wood_floor/wood_floor_diff_1k.jpg";
    const floorNormal = ASSET_BASE + "Textures/jpg/1k/wood_floor/wood_floor_nor_gl_1k.jpg";
    const floorRough = ASSET_BASE + "Textures/jpg/1k/wood_floor/wood_floor_rough_1k.jpg";
    const wallBase = ASSET_BASE + "Textures/jpg/1k/white_plaster_02/white_plaster_02_diff_1k.jpg";
    const wallNormal = ASSET_BASE + "Textures/jpg/1k/white_plaster_02/white_plaster_02_nor_gl_1k.jpg";
    const wallRough = ASSET_BASE + "Textures/jpg/1k/white_plaster_02/white_plaster_02_rough_1k.jpg";

    loadTexture(floorBase, (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1.5, 2);
      t.colorSpace = THREE.SRGBColorSpace;
      materials.floor.map = t;
      materials.floor.color.set("#ffffff");
      materials.floor.needsUpdate = true;
      renderer.shadowMap.needsUpdate = true;
    });
    loadTexture(floorNormal, (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1.5, 2);
      materials.floor.normalMap = t;
      materials.floor.normalScale.set(.32, .32);
      materials.floor.needsUpdate = true;
    });
    loadTexture(floorRough, (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1.5, 2);
      materials.floor.roughnessMap = t;
      materials.floor.needsUpdate = true;
    });

    wallPivots.forEach((entry) => {
      loadTexture(wallBase, (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(1.2, 1.4);
        entry.material.map = t;
        entry.material.color.set("#ffffff");
        entry.material.needsUpdate = true;
      });
      loadTexture(wallNormal, (t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        entry.material.normalMap = t;
        entry.material.normalScale.set(.24, .24);
        entry.material.needsUpdate = true;
      });
      loadTexture(wallRough, (t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        entry.material.roughnessMap = t;
        entry.material.needsUpdate = true;
      });
    });
  }

  function loadTexture(url, onLoad) {
    textureLoader.load(url, (texture) => onLoad(texture), undefined, () => {
      console.warn("[Frezen Tour] Texture fallback used:", url);
    });
  }

  function loadEnvironment() {
    const hdrUrl = ASSET_BASE + "HDRIs/hdr/1k/hotel_room_1k.hdr";
    new RGBELoader().load(hdrUrl, (hdr) => {
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      const pmrem = new THREE.PMREMGenerator(renderer);
      const env = pmrem.fromEquirectangular(hdr).texture;
      scene.environment = env;
      scene.environmentIntensity = .42;
      hdr.dispose();
      pmrem.dispose();
    }, undefined, () => {
      console.warn("[Frezen Tour] Indoor HDRI unavailable; using authored lights.");
    });
  }

  function createModelRoot(spec, sourceScene) {
    const pivot = new THREE.Group();
    pivot.name = "Asset_" + spec.id;
    const model = sourceScene;
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const center = bounds.getCenter(new THREE.Vector3());
    const min = bounds.min.clone();
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= min.y;
    model.traverse((object) => {
      if (!object.isMesh) return;
      object.castShadow = true;
      object.receiveShadow = true;
      if (Array.isArray(object.material)) {
        object.material = object.material.map((m) => m.clone());
      } else if (object.material) {
        object.material = object.material.clone();
      }
    });
    pivot.add(model);
    pivot.position.set(spec.position[0], spec.position[1], spec.position[2]);
    pivot.rotation.y = spec.rotation || 0;
    pivot.scale.setScalar(spec.scale || 1);
    pivot.userData.fullScale = spec.scale || 1;
    pivot.userData.focus = new THREE.Vector3(spec.position[0], spec.position[1] + (spec.focusY || .8), spec.position[2]);
    pivot.visible = true;
    roomRoot.add(pivot);
    assetGroups[spec.id] = pivot;
    focusPoints[spec.id] = pivot.userData.focus;
    return pivot;
  }

  function loadModel(id, url, spec) {
    return new Promise((resolve) => {
      let settled = false;
      const timeoutId = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        assetFailures++;
        console.warn("[Frezen Tour] Model timed out; using room fallback:", id);
        resolve(null);
      }, 18000);
      loader.load(url, (gltf) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        const group = createModelRoot({ id, ...spec }, gltf.scene);
        if (id === "laptop") applyLaptopScreen(gltf.scene);
        resolve(group);
      }, (event) => {
        if (event.total > 0) {
          loaderDetail.textContent = "Memuat model " + id + " · " + Math.round(event.loaded / event.total * 100) + "%";
        }
      }, (error) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        assetFailures++;
        console.warn("[Frezen Tour] Model failed to load:", id, error);
        resolve(null);
      });
    });
  }

  function applyLaptopScreen(model) {
    const candidates = [];
    model.traverse((object) => {
      if (!object.isMesh) return;
      const name = (object.name + " " + object.parent?.name).toLowerCase();
      if (/screen|display|lcd|monitor/.test(name)) candidates.unshift(object);
      else candidates.push(object);
    });
    let target = candidates.find((mesh) => /screen|display|lcd|monitor/i.test(mesh.name + " " + mesh.parent?.name));
    if (!target) {
      let largestArea = 0;
      candidates.forEach((mesh) => {
        const box = new THREE.Box3().setFromObject(mesh);
        const size = box.getSize(new THREE.Vector3());
        const area = size.x * size.y;
        const ratio = Math.max(size.x, size.y) / Math.max(.001, Math.min(size.x, size.y));
        if (ratio > 1.25 && area > largestArea && size.z < Math.min(size.x, size.y) * .38) {
          largestArea = area;
          target = mesh;
        }
      });
    }
    if (target) {
      const materialsList = Array.isArray(target.material) ? target.material : [target.material];
      materialsList.forEach((material) => {
        const displayMaterial = new THREE.MeshBasicMaterial({ map: screenTexture, color: 0xffffff, side: THREE.DoubleSide, toneMapped: false });
        laptopScreenMaterials.push(displayMaterial);
      });
      target.material = Array.isArray(target.material) ? laptopScreenMaterials : laptopScreenMaterials[0];
    }
  }

  function loadFurniture() {
    const specs = [
      { id:"bed", url:ASSETS.bed, position:[-.78,0,.08], rotation:Math.PI / 2, scale:.88, focusY:.56 },
      { id:"wardrobe", url:ASSETS.wardrobe, position:[1.12,0,-.12], rotation:-Math.PI / 2, scale:.92, focusY:1.0 },
      { id:"desk", url:ASSETS.desk, position:[.47,0,-1.42], rotation:Math.PI, scale:.78, focusY:.62 },
      { id:"laptop", url:ASSETS.laptop, position:[.47,.78,-1.47], rotation:0, scale:.6, focusY:.25 },
      { id:"plant", url:ASSETS.plant, position:[-1.12,0,1.36], rotation:0, scale:.72, focusY:.9 },
      { id:"chair", url:ASSETS.chair, position:[.58,0,-.67], rotation:Math.PI, scale:.78, focusY:.62 }
    ];
    const promises = specs.map((spec) => loadModel(spec.id, spec.url, spec));
    Promise.all(promises).then((groups) => {
      const plant = assetGroups.plant;
      if (plant) {
        const clone = plant.clone(true);
        clone.position.set(1.13, 0, -1.72);
        clone.scale.setScalar(.5);
        clone.userData.fullScale = .5;
        roomRoot.add(clone);
        assetGroups.plantBack = clone;
        focusPoints.plantBack = new THREE.Vector3(1.13, .6, -1.72);
      }
      assetsLoaded = groups.filter(Boolean).length;
      furnitureReady = true;
      loaderCount.textContent = assetsLoaded + " / 6";
      if (assetFailures === 0) {
        loaderTitle.textContent = "Ruang 3D siap";
        loaderDetail.textContent = "Seluruh model furnitur berhasil dimuat";
      } else {
        loaderTitle.textContent = "Ruang siap dengan aset cadangan";
        loaderDetail.textContent = assetFailures + " model tidak tersedia; bagian ruang tetap dapat dijelajahi";
      }
      renderer.shadowMap.needsUpdate = true;
      startTourWhenReady();
      maybeFreezeShadowMap();
      window.setTimeout(() => loaderPanel.classList.add("is-ready"), 900);
    });
  }

  function createOrbit() {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enabled = false;
    controls.enableDamping = true;
    controls.dampingFactor = .06;
    controls.enablePan = false;
    controls.minDistance = 1.1;
    controls.maxDistance = 3.6;
    controls.minPolarAngle = .65;
    controls.maxPolarAngle = 1.48;
    controls.target.set(0, .85, -.35);
    controls.addEventListener("change", () => {
      clampOrbitCamera();
    });
  }

  function createDepthOfField() {
    try {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bokehPass = new BokehPass(scene, camera, {
        focus: 3.2,
        aperture: .000075,
        maxblur: .0022
      });
      composer.addPass(bokehPass);
      useComposer = true;
    } catch (error) {
      console.warn("[Frezen Tour] Depth of field disabled:", error);
      useComposer = false;
    }
  }

  function createHotspots() {
    const points = {
      wardrobe: new THREE.Vector3(1.12, 1.05, -.12),
      bed: new THREE.Vector3(-.78, .68, .08),
      desk: new THREE.Vector3(.47, .92, -1.42),
      laptop: new THREE.Vector3(.47, 1.08, -1.47)
    };
    Object.keys(points).forEach((key) => {
      focusPoints["hotspot_" + key] = points[key];
    });
    hotspots.forEach((button) => {
      button.addEventListener("click", () => {
        const kind = button.dataset.hotspot;
        if (kind === "laptop") {
          setLaptopPower(!screenIsOn);
          return;
        }
        openDetail(kind);
      });
    });
  }

  function createBlueprintReveal(t) {
    const reveal = smoothstep(0, 1.18, t);
    drawFloorplan(reveal);
    if (blueprintPlane) blueprintPlane.material.opacity = 1 - smoothstep(1.05, 1.75, t);
  }

  function applyIntro(t) {
    introTime = clamp(t, 0, INTRO_DURATION);
    const fold = easeFold(smoothstep(1.18, 3.12, introTime));
    const materialize = smoothstep(3.08, 4.4, introTime);
    const growth = smoothstep(4.25, 7.05, introTime);
    const positionProgress = smoothstep(0, INTRO_DURATION, introTime);

    createBlueprintReveal(introTime);
    if (wallRoot) wallRoot.visible = introTime > 2.65;
    wallPivots.forEach((entry) => {
      const targetAngle = entry.axis === "x"
        ? (entry.startAngle > 0 ? 0 : 0)
        : 0;
      const angle = lerp(entry.startAngle, targetAngle, fold);
      if (entry.axis === "x") entry.hinge.rotation.x = angle;
      else entry.hinge.rotation.z = angle;
      entry.material.color.setRGB(
        lerp(.77, .89, materialize),
        lerp(.74, .85, materialize),
        lerp(.67, .78, materialize)
      );
    });
    if (ceiling) ceiling.visible = introTime > 3.8;
    if (blueprintPlane) blueprintPlane.visible = introTime < 1.9;

    Object.keys(assetGroups).forEach((id) => {
      const group = assetGroups[id];
      if (!group) return;
      const fullScale = group.userData.fullScale || 1;
      const isPlant = id.indexOf("plant") === 0;
      const appear = isPlant ? growth : smoothstep(3.2, 4.5, introTime);
      const scaleValue = Math.max(.001, (isPlant ? easeOutBackBotanical(appear) : appear) * fullScale);
      group.scale.setScalar(scaleValue);
    });

    camera.position.copy(introPositionCurve.getPoint(positionProgress));
    camera.lookAt(introTargetCurve.getPoint(positionProgress));
    camera.fov = lerp(38, 46, smoothstep(2.7, 6.7, introTime));
    camera.updateProjectionMatrix();
    applyMoodBlend("afternoon", "golden", positionProgress);

    updateIntroUI(introTime);
    if (introTime >= INTRO_DURATION) finishIntro();
  }

  function updateIntroUI(t) {
    const percent = Math.round((t / INTRO_DURATION) * 100);
    introPercent.textContent = String(percent).padStart(2, "0") + "%";
    introProgressFill.style.width = percent + "%";
    const phase = t < 1.25 ? "01 / ARCHIVAL PLAN"
      : t < 3.15 ? "02 / INK & CLAY"
      : t < 4.4 ? "03 / MATERIALIZATION"
      : "04 / LIVING DETAIL";
    introPhase.textContent = phase;
  }

  function maybeFreezeShadowMap() {
    if (!introFinished || !furnitureReady || !renderer) return;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
  }

  function finishIntro() {
    if (introFinished) return;
    introFinished = true;
    introTime = INTRO_DURATION;
    applyIntro(INTRO_DURATION);
    introProgress.classList.add("is-done");
    const first = getChapterPose(0);
    if (first) applyCameraPose(first, true);
    maybeFreezeShadowMap();
  }

  function startIntro() {
    introFinished = false;
    introStarted = true;
    introStartTime = performance.now();
    introProgress.classList.remove("is-done");
    introProgress.hidden = false;
    applyIntro(0);
  }

  function getChapterScrollCenter(index) {
    const el = chapters[index];
    if (!el) return 0;
    return el.getBoundingClientRect().top + window.scrollY + el.offsetHeight / 2 - window.innerHeight / 2;
  }

  function getScrollProgress() {
    const start = getChapterScrollCenter(0);
    const end = getChapterScrollCenter(chapters.length - 1);
    return clamp((window.scrollY - start) / Math.max(1, end - start), 0, 1);
  }

  const SCROLL_KEYFRAMES = [
    // Entry: approach the room through the open door.
    { pos:[1.08,1.62,2.88], target:[.05,.95,-.6], fov:46, focus:3.6, aperture:.00008, mood:"afternoon" },
    // Wardrobe: stop outside its inward-facing front, not beside its side panel.
    { pos:[.20,1.48,-.18], target:[1.10,1.04,-.12], fov:34, focus:1.25, aperture:.00012, mood:"golden", holdToNext:true },
    // Bed: keep the camera planted at the wardrobe stop and rotate only the look direction.
    { pos:[.20,1.48,-.18], target:[-.78,.72,.12], fov:36, focus:1.7, aperture:.00013, mood:"afternoon" },
    // Laptop: approach from the user's side of the desk so the display faces the camera.
    { pos:[.02,1.38,-.42], target:[.47,1.08,-1.48], fov:27, focus:.9, aperture:.00017, mood:"golden" }
  ];

  function hermite(a, b, prev, next, t) {
    const t2 = t * t;
    const t3 = t2 * t;
    const m0 = (b - prev) * .5;
    const m1 = (next - a) * .5;
    return (2 * t3 - 3 * t2 + 1) * a
      + (t3 - 2 * t2 + t) * m0
      + (-2 * t3 + 3 * t2) * b
      + (t3 - t2) * m1;
  }

  const SCROLL_POSITION_CURVE = new THREE.CatmullRomCurve3(SCROLL_KEYFRAMES.map(frame => new THREE.Vector3(...frame.pos)), false, "centripetal", .5);
  const SCROLL_TARGET_CURVE = new THREE.CatmullRomCurve3(SCROLL_KEYFRAMES.map(frame => new THREE.Vector3(...frame.target)), false, "centripetal", .5);

  function interpolateKeyframes(progress) {
    const count = SCROLL_KEYFRAMES.length;
    const scaled = clamp(progress, 0, 1) * (count - 1);
    const index = Math.min(count - 2, Math.floor(scaled));
    const t = scaled - index;
    const a = SCROLL_KEYFRAMES[index];
    const b = SCROLL_KEYFRAMES[index + 1];
    const prev = SCROLL_KEYFRAMES[Math.max(0, index - 1)];
    const next = SCROLL_KEYFRAMES[Math.min(count - 1, index + 2)];
    const arcWeight = Math.sin(t * Math.PI) * .65;
    const curvePos = SCROLL_POSITION_CURVE.getPoint(clamp(progress, 0, 1));
    const curveTarget = SCROLL_TARGET_CURVE.getPoint(clamp(progress, 0, 1));
    const vector = (key) => {
      const out = new THREE.Vector3();
      const catmull = key === "pos" ? curvePos : curveTarget;
      for (const axis of [0, 1, 2]) {
        const hermiteValue = hermite(a[key][axis], b[key][axis], prev[key][axis], next[key][axis], t);
        const blended = lerp(hermiteValue, catmull.getComponent(axis), arcWeight);
        out.setComponent(axis, blended + (key === "pos" && axis === 1 ? arcWeight * .12 : 0));
      }
      return out;
    };
    return {
      pos:a.holdToNext ? new THREE.Vector3(...a.pos) : vector("pos"),
      target:vector("target"),
      fov:lerp(a.fov, b.fov, t),
      focus:lerp(a.focus, b.focus, t),
      aperture:lerp(a.aperture, b.aperture, t),
      moodA:a.mood,
      moodB:b.mood,
      moodBlend:smoothstep(0, 1, t)
    };
  }

  function getChapterPose(index) {
    return interpolateKeyframes(index / (chapters.length - 1));
  }

  function applyCameraPose(pose, snap) {
    if (freeOrbit || !camera) return;
    if (snap) {
      camera.position.copy(pose.pos);
      camera.lookAt(pose.target);
    } else {
      camera.position.lerp(pose.pos, .11);
      const currentTarget = new THREE.Vector3();
      camera.getWorldDirection(currentTarget).multiplyScalar(2).add(camera.position);
      currentTarget.lerp(pose.target, .12);
      camera.lookAt(currentTarget);
    }
    camera.fov = lerp(camera.fov, pose.fov, snap ? 1 : .12);
    camera.updateProjectionMatrix();
    if (bokehPass) {
      bokehPass.materialBokeh.uniforms.focus.value = pose.focus;
      bokehPass.materialBokeh.uniforms.aperture.value = pose.aperture;
    }
    applyMoodBlend(pose.moodA, pose.moodB, pose.moodBlend);
  }

  const MOODS = {
    afternoon: { hemi:"#e6eee8", ambient:"#e5dcc7", sun:"#ffe7c8", sunPower:2.1, fill:1.35, window:1.15, desk:.26, fog:"#aab8b2" },
    golden: { hemi:"#f0dfc7", ambient:"#ebcfa8", sun:"#ffc77e", sunPower:1.65, fill:1.0, window:1.25, desk:.45, fog:"#b3a08d" },
    sunset: { hemi:"#d9b9a0", ambient:"#c99e80", sun:"#f5a56e", sunPower:1.05, fill:.72, window:.85, desk:.75, fog:"#8e8881" },
    bluehour: { hemi:"#9db1bd", ambient:"#647e8b", sun:"#90a9ba", sunPower:.55, fill:.5, window:.36, desk:1.1, fog:"#627780" },
    night: { hemi:"#8095a9", ambient:"#52677b", sun:"#8ca6c4", sunPower:.3, fill:.34, window:.18, desk:1.4, fog:"#3d505b" }
  };

  function applyMoodBlend(moodA, moodB, blend) {
    if (!moodA || !moodB || !moodLights) return;
    const a = MOODS[moodA] || MOODS.afternoon;
    const b = MOODS[moodB] || MOODS.afternoon;
    const t = clamp(blend || 0, 0, 1);
    const colorAt = key => new THREE.Color(a[key]).lerp(new THREE.Color(b[key]), t);
    const numberAt = key => lerp(a[key], b[key], t);
    const { hemi, ambient, sun, windowLight, deskLamp } = moodLights;
    hemi.color.lerp(colorAt("hemi"), .12);
    ambient.color.lerp(colorAt("ambient"), .12);
    sun.color.lerp(colorAt("sun"), .12);
    sun.intensity = lerp(sun.intensity, numberAt("sunPower"), .12);
    hemi.intensity = lerp(hemi.intensity, numberAt("fill"), .12);
    windowLight.intensity = lerp(windowLight.intensity, numberAt("window"), .12);
    deskLamp.intensity = lerp(deskLamp.intensity, numberAt("desk"), .12);
    scene.fog.color.lerp(colorAt("fog"), .12);
  }

  function updateScrollCamera() {
    if (freeOrbit || !introFinished || !chapters.length) return;
    scrollProgress = getScrollProgress();
    const pose = interpolateKeyframes(scrollProgress);
    applyCameraPose(pose, false);
    const index = clamp(Math.round(scrollProgress * (chapters.length - 1)), 0, chapters.length - 1);
    updateChapterUI(index);
    updateHotspots();
  }

  function updateChapterUI(index) {
    if (index === activeChapter) return;
    activeChapter = index;
    progressIndex.innerHTML = String(index + 1).padStart(2, "0") + " <i>/</i> " + String(chapters.length).padStart(2, "0");
    progressLabel.textContent = chapterNames[index] || "ROOM TOUR";
    progressFill.style.width = (index / (chapters.length - 1) * 100) + "%";
    chapterRail.querySelectorAll("button").forEach((button) => {
      const current = Number(button.dataset.gotoChapter) === index;
      if (current) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    });
    cameraPrevious.disabled = index === 0;
    cameraNext.disabled = index === chapters.length - 1;
  }

  function goToChapter(index) {
    const target = clamp(index, 0, chapters.length - 1);
    if (freeOrbit) setFreeOrbit(false);
    const el = chapters[target];
    if (!el) return;
    el.scrollIntoView({ behavior: REDUCED_MOTION ? "auto" : "smooth", block: "center" });
  }

  function createScreenMaterial() {
    return new THREE.MeshBasicMaterial({ map:screenTexture, toneMapped:false, side:THREE.DoubleSide });
  }

  function setLaptopPower(enabled) {
    screenIsOn = Boolean(enabled);
    drawLaptopScreen(screenTexture, screenIsOn);
    laptopScreenMaterials.forEach((material) => {
      material.map = screenTexture;
      material.needsUpdate = true;
    });
    const action = document.getElementById("laptopPowerAction");
    if (action) action.innerHTML = screenIsOn ? "Laptop aktif · Workspace siap <span aria-hidden='true'>↗</span>" : "Nyalakan laptop <span aria-hidden='true'>↗</span>";
    if (screenIsOn) {
      openDetail("desk");
    }
  }

  function openDetail(name) {
    panelNodes.forEach((node) => { node.hidden = node.dataset.panelContent !== name; });
    detailPanel.hidden = false;
    document.body.classList.add("detail-open");
    detailClose.focus({ preventScroll:true });
  }

  function closeDetail() {
    detailPanel.hidden = true;
    panelNodes.forEach((node) => { node.hidden = true; });
    document.body.classList.remove("detail-open");
  }

  function setFreeOrbit(enabled) {
    freeOrbit = Boolean(enabled);
    if (freeOrbit) {
      savedOrbitScroll = window.scrollY;
      controls.enabled = true;
      controls.target.set(.05, .8, -.3);
      controls.update();
      document.body.classList.add("free-orbit");
      freeOrbitButton.setAttribute("aria-pressed", "true");
      returnButton.hidden = false;
      freeOrbitButton.hidden = true;
    } else {
      controls.enabled = false;
      document.body.classList.remove("free-orbit");
      returnButton.hidden = true;
      freeOrbitButton.hidden = false;
      freeOrbitButton.setAttribute("aria-pressed", "false");
      camera.position.set(interpolateKeyframes(scrollProgress).pos.x, interpolateKeyframes(scrollProgress).pos.y, interpolateKeyframes(scrollProgress).pos.z);
      const pose = interpolateKeyframes(scrollProgress);
      camera.lookAt(pose.target);
      window.scrollTo({ top:savedOrbitScroll, behavior:REDUCED_MOTION ? "auto" : "smooth" });
      updateScrollCamera();
    }
  }

  function clampOrbitCamera() {
    if (!freeOrbit || !camera) return;
    camera.position.x = clamp(camera.position.x, -1.34, 1.34);
    camera.position.z = clamp(camera.position.z, -1.83, 2.35);
    camera.position.y = clamp(camera.position.y, .35, 2.35);
    controls.target.x = clamp(controls.target.x, -1.3, 1.3);
    controls.target.z = clamp(controls.target.z, -1.8, 1.9);
    controls.target.y = clamp(controls.target.y, .25, 2.0);
  }

  function updateHotspots() {
    if (!camera || freeOrbit || TOUCH_MODE) return;
    const positions = {
      wardrobe:focusPoints.hotspot_wardrobe,
      bed:focusPoints.hotspot_bed,
      desk:focusPoints.hotspot_desk,
      laptop:focusPoints.hotspot_laptop
    };
    hotspots.forEach((button) => {
      const point = positions[button.dataset.hotspot];
      if (!point) return;
      const projected = point.clone().project(camera);
      const visible = projected.z > -1 && projected.z < 1 && Math.abs(projected.x) < 1.25 && Math.abs(projected.y) < 1.15;
      button.classList.toggle("is-visible", visible && introFinished);
      if (visible) {
        button.style.left = ((projected.x * .5 + .5) * window.innerWidth) + "px";
        button.style.top = ((-projected.y * .5 + .5) * window.innerHeight) + "px";
      }
    });
  }

  function onPointerUp(event) {
    if (!assetGroups.laptop || screenIsOn || !event.isPrimary) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hitList = [];
    assetGroups.laptop.traverse((object) => {
      if (object.isMesh) hitList.push(object);
    });
    const hits = raycaster.intersectObjects(hitList, false);
    if (hits.length) setLaptopPower(true);
  }

  function onResize() {
    if (!renderer || !camera) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, TOUCH_MODE ? 1.2 : 1.55));
    renderer.setSize(width, height, false);
    if (composer) composer.setSize(width, height);
  }

  function renderLoop(now) {
    renderFrame = requestAnimationFrame(renderLoop);
    const dt = Math.min(.05, previousTime ? (now - previousTime) / 1000 : .016);
    previousTime = now;

    if (!introFinished) {
      const elapsed = (now - introStartTime) / 1000;
      if (REDUCED_MOTION) applyIntro(INTRO_DURATION);
      else applyIntro(elapsed);
    } else if (!freeOrbit && pendingScroll) {
      pendingScroll = false;
      updateScrollCamera();
    }

    if (controls && controls.enabled) {
      controls.update();
      clampOrbitCamera();
    }

    updateHotspots();
    if (useComposer && composer && !freeOrbit) composer.render(dt);
    else renderer.render(scene, camera);
  }

  function startTourWhenReady() {
    if (!furnitureReady || !uiInitialized || tourStarted) return;
    tourStarted = true;
    const startButton = document.getElementById("introStart");
    const replayButton = document.getElementById("tourReplay");
    startButton.disabled = false;
    introSkip.disabled = false;
    replayButton.disabled = false;
    loaderCount.textContent = assetsLoaded + " / 6";
    if (SKIP_INTRO || REDUCED_MOTION) {
      startIntro();
      finishIntro();
    } else {
      startIntro();
      if (window.scrollY > Math.max(80, window.innerHeight * .12)) finishIntro();
    }
  }

  function initUI() {
    document.getElementById("tourYear").textContent = new Date().getFullYear();

    window.addEventListener("scroll", () => {
      if (header) header.classList.toggle("is-scrolled", window.scrollY > 20);
      if (tourStarted && !introFinished && introStarted) {
        if (performance.now() - introStartTime > 600) finishIntro();
      }
      pendingScroll = true;
    }, { passive:true });

    window.addEventListener("wheel", () => {
      if (tourStarted && !introFinished && performance.now() - introStartTime > 600) finishIntro();
    }, { passive:true, once:false });

    if (menuToggle && mobileMenu) {
      menuToggle.addEventListener("click", () => {
        const opened = mobileMenu.classList.toggle("open");
        menuToggle.setAttribute("aria-expanded", String(opened));
        menuToggle.setAttribute("aria-label", opened ? "Tutup navigasi" : "Buka navigasi");
      });
      mobileMenu.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => {
        mobileMenu.classList.remove("open");
        menuToggle.setAttribute("aria-expanded", "false");
      }));
    }

    document.getElementById("introStart").addEventListener("click", () => {
      if (!tourStarted) return;
      if (!introFinished) finishIntro();
      goToChapter(0);
    });
    document.getElementById("tourReplay").addEventListener("click", () => {
      if (!tourStarted) return;
      window.scrollTo({ top:0, behavior:REDUCED_MOTION ? "auto" : "smooth" });
      startIntro();
    });
    introSkip.addEventListener("click", finishIntro);
    cameraPrevious.addEventListener("click", () => goToChapter(activeChapter - 1));
    cameraNext.addEventListener("click", () => goToChapter(activeChapter + 1));
    freeOrbitButton.addEventListener("click", () => setFreeOrbit(true));
    returnButton.addEventListener("click", () => setFreeOrbit(false));
    detailClose.addEventListener("click", closeDetail);

    document.querySelectorAll("[data-goto-chapter]").forEach((button) => {
      button.addEventListener("click", () => goToChapter(Number(button.dataset.gotoChapter)));
    });
    document.querySelectorAll("[data-open-panel]").forEach((button) => {
      button.addEventListener("click", () => openDetail(button.dataset.openPanel));
    });
    document.querySelectorAll("[data-tour-jump]").forEach((button) => {
      button.addEventListener("click", () => {
        const index = Number(button.dataset.tourJump);
        goToChapter(index);
      });
    });

    const laptopAction = document.getElementById("laptopPowerAction");
    if (laptopAction) laptopAction.addEventListener("click", () => {
      setLaptopPower(true);
      goToChapter(3);
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !detailPanel.hidden) closeDetail();
      if (event.key === "Escape" && freeOrbit) setFreeOrbit(false);
    });
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    document.getElementById("introStart").disabled = true;
    introSkip.disabled = true;
    document.getElementById("tourReplay").disabled = true;
    introPhase.textContent = "00 / MENYIAPKAN RUANG";
    introPercent.textContent = "—";
    updateChapterUI(0);
    uiInitialized = true;
    startTourWhenReady();
  }

  function init() {
    try {
      createRenderer();
      createScene();
      initUI();
      onResize();
      window.addEventListener("resize", onResize, { passive:true });
      renderFrame = requestAnimationFrame(renderLoop);
      if (window.ResizeObserver) {
        resizeObserver = new ResizeObserver(onResize);
        resizeObserver.observe(document.documentElement);
      }
      window.__sceneDebug = {
        setIntroTime(seconds) {
          applyIntro(clamp(seconds, 0, INTRO_DURATION));
        },
        setScrollProgress(value) {
          scrollProgress = clamp(value, 0, 1);
          applyCameraPose(interpolateKeyframes(scrollProgress), true);
          updateChapterUI(Math.round(scrollProgress * (chapters.length - 1)));
        },
        replayIntro: startIntro,
        scene,
        camera,
        renderer
      };
    } catch (error) {
      console.error("[Frezen Tour] 3D initialization failed:", error);
      fallback.hidden = false;
      loaderPanel.classList.add("is-ready");
    }
  }

  init();
})();