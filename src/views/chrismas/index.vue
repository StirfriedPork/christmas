<template>
  <div 
    class="tree-container" 
    @mousedown="unlockAudio" 
    @touchstart="unlockAudio"
  >
    <transition name="fade">
      <div v-if="isLoading" class="loading-overlay">
        <div class="loading-content">
          <div class="spinner"></div>
          <div class="progress-text">圣诞加载中…… {{ loadingProgress }}%</div>
          <div class="progress-bar">
            <div class="progress-inner" :style="{ width: loadingProgress + '%' }"></div>
          </div>
        </div>
      </div>
    </transition>

    <div ref="canvasContainer" class="canvas-wrapper"></div>
    
    <div class="ui-overlay">
      <transition name="fade">
        <div v-if="!isFocused && !isLoading" class="header-ui">
          <h1 class="title">圣诞快乐</h1>
          <p class="subtitle">拖拽旋转 • 点击照片开启回忆</p>
        </div>
      </transition>

      <transition name="fade">
        <div v-if="isFocused" class="focus-ui">
          <button class="btn back-btn" @click.stop="resetView">开始旋转</button>
        </div>
      </transition>

      <div v-if="audioSuspended && !isLoading" class="audio-tip" @click="unlockAudio">
        点击屏幕开启音乐与交互 🎄
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
import TWEEN from '@tweenjs/tween.js';

// --- 变量定义 (严格保留原名) ---
const canvasContainer = ref(null);
const isFocused = ref(false);
const audioSuspended = ref(true);
const isLoading = ref(true);
const loadingProgress = ref(0);

let renderer, scene, camera, controls, animationId;
let snowSystem, treeGroup, starMat;
let star; 
let audioContext, audioBuffer, audioSource, gainNode;

const photos = []; 
const PHOTO_COUNT = 50; 
const TREE_HEIGHT = 16;
const BASE_RADIUS = 8;

const LOCAL_MUSIC = '/music/TaylorSwift_LastChristmas.mp3';
const getLocalImg = (i) => `/images/photo${(i %10)+1}.jpg`;

// --- 1. 音乐系统 (针对手机端优化) ---
const initAudioSystem = async () => {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    audioContext = new AudioContextClass();
    
    gainNode = audioContext.createGain();
    gainNode.connect(audioContext.destination);
    gainNode.gain.setValueAtTime(0, audioContext.currentTime);

    const response = await fetch(LOCAL_MUSIC);
    const arrayBuffer = await response.arrayBuffer();
    
    // 使用 Promise 语法适配移动端解码
    audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
    
    audioSource = audioContext.createBufferSource();
    audioSource.buffer = audioBuffer;
    audioSource.loop = true;
    audioSource.connect(gainNode);
    // 注意：移动端禁止在此处 start()
  } catch (e) {
    console.warn("音频系统初始化待交互");
  }
};

const unlockAudio = () => {
  if (!audioContext) return;

  // 1. 恢复上下文 (iOS 必须在触摸事件回调内调用)
  if (audioContext.state === 'suspended') {
    audioContext.resume();
  }

  // 2. 启动音频源
  if (audioSuspended.value && audioSource) {
    try {
      audioSource.start(0);
      gainNode.gain.linearRampToValueAtTime(0.5, audioContext.currentTime + 2);
      audioSuspended.value = false;
      console.log("音频已成功激活");
    } catch (err) {
      // 避免重复 start 导致的报错
      audioSuspended.value = false;
    }
  }
};

// --- 2. 照片节点创建 ---
const createPhotoNode = (index, texture) => {
  const progress = index / PHOTO_COUNT;
  const angle = progress * Math.PI * 12;
  const r = BASE_RADIUS * Math.pow(1 - progress, 1.1);
  const y = progress * TREE_HEIGHT;

  const group = new THREE.Group();
  texture.colorSpace = THREE.SRGBColorSpace;
  
  const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.FrontSide });
  const backMat = mat.clone();

  const front = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), mat);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), backMat);
  back.rotation.y = Math.PI;
  back.position.z = -0.015;

  const border = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 1.65), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  border.position.z = -0.007;

  group.add(front, back, border);
  group.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
  group.lookAt(0, y + 1.5, 0);

  group.userData = { 
    oriPos: group.position.clone(), 
    oriQuat: group.quaternion.clone() 
  };
  return group;
};

// --- 3. 核心交互逻辑 (控制滚动停止与恢复) ---
const focusPhoto = (obj) => {
  isFocused.value = true;
  controls.enabled = false;

  // 计算相对于 treeGroup 顶部的特写位置
  const targetLocalPos = new THREE.Vector3(0, 8, 12); 

  new TWEEN.Tween(obj.position)
    .to({ x: targetLocalPos.x, y: targetLocalPos.y, z: targetLocalPos.z }, 1000)
    .easing(TWEEN.Easing.Cubic.Out)
    .start();

  new TWEEN.Tween(obj.rotation)
    .to({ x: 0, y: 0, z: 0 }, 1000)
    .easing(TWEEN.Easing.Cubic.Out)
    .start();
};

const resetView = () => {
  const t = photos.find(p => !p.position.equals(p.userData.oriPos));
  if (!t) {
    isFocused.value = false;
    controls.enabled = true;
    return;
  }

  new TWEEN.Tween(t.position)
    .to({ x: t.userData.oriPos.x, y: t.userData.oriPos.y, z: t.userData.oriPos.z }, 800)
    .easing(TWEEN.Easing.Cubic.InOut)
    .start();

  new TWEEN.Tween(t.quaternion)
    .to({ 
      x: t.userData.oriQuat.x, 
      y: t.userData.oriQuat.y, 
      z: t.userData.oriQuat.z, 
      w: t.userData.oriQuat.w 
    }, 800)
    .easing(TWEEN.Easing.Cubic.InOut)
    .onComplete(() => {
      isFocused.value = false;
      controls.enabled = true;
    })
    .start();
};

const onDocClick = (e) => {
  if (isLoading.value || !renderer) return;

  if (isFocused.value) {
    resetView();
    return;
  }

  const rect = renderer.domElement.getBoundingClientRect();
  const mouse = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  const ray = new THREE.Raycaster();
  ray.setFromCamera(mouse, camera);
  const hits = ray.intersectObjects(photos, true);

  if (hits && hits.length > 0) {
    let target = hits[0].object;
    while (target.parent && !photos.includes(target)) target = target.parent;
    if (photos.includes(target)) focusPhoto(target);
  }
};

// --- 4. 初始化 ---
const initThree = () => {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x00060d);
  scene.fog = new THREE.FogExp2(0x00060d, 0.012);

  camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
  renderer = new THREE.WebGLRenderer({ antialias: true });
  canvasContainer.value.appendChild(renderer.domElement);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;

  treeGroup = new THREE.Group();
  treeGroup.position.y = -8;
  scene.add(treeGroup);

  const manager = new THREE.LoadingManager();
  manager.onProgress = (u, l, t) => { loadingProgress.value = Math.floor((l / t) * 100); };
  manager.onLoad = () => { setTimeout(() => { isLoading.value = false; }, 500); };

  const loader = new THREE.TextureLoader(manager);
  for (let i = 0; i < PHOTO_COUNT; i++) {
    loader.load(getLocalImg(i), (tex) => {
      const node = createPhotoNode(i, tex);
      photos.push(node);
      treeGroup.add(node);
    });
  }

  const starGeo = new THREE.OctahedronGeometry(1.2, 0);
  starMat = new THREE.MeshBasicMaterial({ color: 0xffd700, transparent: true, opacity: 0.9 });
  star = new THREE.Mesh(starGeo, starMat);
  star.position.y = TREE_HEIGHT + 0.8;
  treeGroup.add(star);

  const snowGeo = new THREE.BufferGeometry();
  const snowPoints = [];
  for (let i = 0; i < 1800; i++) snowPoints.push((Math.random() - 0.5) * 80, Math.random() * 40, (Math.random() - 0.5) * 80);
  snowGeo.setAttribute('position', new THREE.Float32BufferAttribute(snowPoints, 3));
  snowSystem = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.15, transparent: true, opacity: 0.6 }));
  scene.add(snowSystem);

  window.addEventListener('resize', handleResize);
  handleResize();
};

const handleResize = () => {
  const aspect = window.innerWidth / window.innerHeight;
  camera.aspect = aspect;
  camera.position.z = aspect < 1 ? 40 : 30;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
};

const animate = () => {
  animationId = requestAnimationFrame(animate);
  TWEEN.update();
  
  if (!isLoading.value) {
    if (!isFocused.value) {
      treeGroup.rotation.y += 0.0025;
    }
    
    if (star) {
      star.rotation.y += 0.03;
      star.material.opacity = 0.6 + Math.sin(Date.now() * 0.003) * 0.3;
    }

    if (snowSystem) {
      const p = snowSystem.geometry.attributes.position.array;
      for (let i = 1; i < p.length; i += 3) {
        p[i] -= 0.06;
        if (p[i] < -15) p[i] = 25;
      }
      snowSystem.geometry.attributes.position.needsUpdate = true;
    }
  }
  
  controls.update();
  renderer.render(scene, camera);
};

onMounted(() => {
  initThree();
  initAudioSystem();
  animate();
  window.addEventListener('click', onDocClick);
});

onBeforeUnmount(() => {
  cancelAnimationFrame(animationId);
  window.removeEventListener('click', onDocClick);
  window.removeEventListener('resize', handleResize);
  scene.traverse(node => {
    if (node.geometry) node.geometry.dispose();
    if (node.material) {
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      mats.forEach(m => m.dispose());
    }
  });
  if (audioContext) audioContext.close();
  renderer.dispose();
});
</script>

<style scoped>
.tree-container { width: 100vw; height: 100vh; position: relative; background: #00060d; overflow: hidden; touch-action: none; }
.canvas-wrapper { width: 100%; height: 100%; }

.loading-overlay { position: absolute; top: 0; left: 0; width: 100%; height: 100%; background: #00060d; z-index: 100; display: flex; justify-content: center; align-items: center; }
.loading-content { text-align: center; color: white; width: 250px; }
.spinner { width: 40px; height: 40px; border: 3px solid rgba(255,255,255,0.1); border-top-color: #ffd700; border-radius: 50%; animation: spin 1s linear infinite; margin: 0 auto 20px; }
.progress-bar { width: 100%; height: 3px; background: rgba(255,255,255,0.1); margin-top: 15px; border-radius: 2px; }
.progress-inner { height: 100%; background: #ffd700; transition: width 0.2s; border-radius: 2px; }

@keyframes spin { to { transform: rotate(360deg); } }

.ui-overlay { position: absolute; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none; z-index: 10; display: flex; flex-direction: column; align-items: flex-start; }
.header-ui { margin-top: 10vh; text-align: center; }
.title { color: white; font-weight: 100; letter-spacing: 8px; font-size: 1.8rem; }
.subtitle { color: rgba(255,255,255,0.3); margin-top: 10px; letter-spacing: 3px; font-size: 0.8rem; }
.focus-ui { position: absolute; bottom: 12%; pointer-events: auto; }
.btn { cursor: pointer; border: none; font-weight: bold; padding: 12px 40px; background: #c0392b; color: white; border-radius: 30px; box-shadow: 0 4px 15px rgba(0,0,0,0.3); -webkit-tap-highlight-color: transparent; }

.audio-tip { 
  position: absolute; bottom: 40px; color: white; font-size: 0.8rem; 
  background: rgba(192, 57, 43, 0.8); padding: 10px 25px; border-radius: 25px;
  animation: breathe 2.5s infinite; pointer-events: auto; cursor: pointer;
  box-shadow: 0 0 20px rgba(192, 57, 43, 0.4);
}

@keyframes breathe { 0%, 100% { opacity: 0.6; transform: scale(0.95); } 50% { opacity: 1; transform: scale(1); } }
.fade-enter-active, .fade-leave-active { transition: opacity 0.6s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }

/* 适配移动端标题大小 */
@media (max-width: 768px) {
  .title { font-size: 1.4rem; letter-spacing: 5px; }
}
</style>