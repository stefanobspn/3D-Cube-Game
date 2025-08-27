import * as THREE from 'three';

// --- SCENE SETUP ---
let scene, camera, renderer, raycaster, clickSound, backgroundTexture;
let score = 0;
let highScore = 0;
let isGameOver = false;
const gameObjects = [];
const particles = [];
const INITIAL_CUBE_COUNT = 10;
const BOMB_COUNT = 5;

const BACKGROUND_GRADIENTS = [
    { top: '#1a1a1a', bottom: '#1a1a1a' }, // Default Dark
    { top: '#0f2027', bottom: '#203a43' }, // Midnight City
    { top: '#2c3e50', bottom: '#4ca1af' }, // Slate to Teal
    { top: '#3E5151', bottom: '#1F2833' }, // Dark Teal to Dark Blue
    { top: '#485563', bottom: '#29323c' }, // Gravel
    { top: '#536976', bottom: '#292E49' }  // Twilight
];

// UI Elements
const scoreElement = document.getElementById('score');
const highScoreElement = document.getElementById('high-score');
const restartBtn = document.getElementById('restart-btn');
const tryAgainBtn = document.getElementById('try-again-btn');
const canvas = document.getElementById('game-canvas');
const gameOverOverlay = document.getElementById('game-over-overlay');

function init() {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.z = 30;
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
    scene.add(ambientLight);
    const directionalLight = new THREE.DirectionalLight(0xffffff, 1.2);
    directionalLight.position.set(5, 10, 7.5);
    scene.add(directionalLight);
    raycaster = new THREE.Raycaster();
    clickSound = new Audio('click-sound-effect.mp3');
    updateBackground(0);
    loadHighScore();
    setupInitialState();
    window.addEventListener('resize', onWindowResize, false);
    window.addEventListener('click', onMouseClick, false);
    restartBtn.addEventListener('click', restartGame);
    tryAgainBtn.addEventListener('click', restartGame);
    animate();
}

// --- BACKGROUND & MESH CREATION ---
function updateBackground(level) {
    if (backgroundTexture) backgroundTexture.dispose();
    const gradient = BACKGROUND_GRADIENTS[level % BACKGROUND_GRADIENTS.length];
    const canvas = document.createElement('canvas');
    canvas.width = 2; canvas.height = 256;
    const context = canvas.getContext('2d');
    const grad = context.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, gradient.top);
    grad.addColorStop(1, gradient.bottom);
    context.fillStyle = grad;
    context.fillRect(0, 0, 2, 256);
    backgroundTexture = new THREE.CanvasTexture(canvas);
    scene.background = backgroundTexture;
}

function createBomb() {
    const bombGroup = new THREE.Group();
    const bodyGeo = new THREE.SphereGeometry(1.2, 32, 16);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 0.5, roughness: 0.6 });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    bombGroup.add(body);
    const fuseGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.4, 8);
    const fuseMat = new THREE.MeshStandardMaterial({ color: 0x888888 });
    const fuse = new THREE.Mesh(fuseGeo, fuseMat);
    fuse.position.y = 1.2;
    bombGroup.add(fuse);
    bombGroup.userData.type = 'villain';
    return bombGroup;
}

function createNormalCube() {
    const geometry = new THREE.BoxGeometry(2, 2, 2);
    const material = new THREE.MeshStandardMaterial({ color: Math.random() * 0xffffff, metalness: 0.3, roughness: 0.5 });
    const cube = new THREE.Mesh(geometry, material);
    cube.userData.type = 'normal';
    return cube;
}

function createSplash(position, color, count = 20) {
    for (let i = 0; i < count; i++) {
        const particleGeo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
        const particleMat = new THREE.MeshBasicMaterial({ color: color, transparent: true });
        const particle = new THREE.Mesh(particleGeo, particleMat);
        particle.position.copy(position);
        particle.userData.velocity = new THREE.Vector3((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5);
        particle.userData.lifetime = Math.random() * 100 + 50;
        particles.push(particle);
        scene.add(particle);
    }
}

// --- GAME LOGIC ---
function spawnNewObject(type) {
    const obj = type === 'villain' ? createBomb() : createNormalCube();
    obj.position.set(
        (Math.random() - 0.5) * 40,
        (Math.random() - 0.5) * 40,
        (Math.random() - 0.5) * 20
    );
    obj.rotation.set(
        Math.random() * 2 * Math.PI,
        Math.random() * 2 * Math.PI,
        0
    );
    gameObjects.push(obj);
    scene.add(obj);
}

function setupInitialState() {
    for (let i = 0; i < INITIAL_CUBE_COUNT; i++) spawnNewObject('normal');
    for (let i = 0; i < BOMB_COUNT; i++) spawnNewObject('villain');
}

function repositionRandomBomb() {
    const bombs = gameObjects.filter(obj => obj.userData.type === 'villain');
    if (bombs.length > 0) {
        const bombToMove = bombs[Math.floor(Math.random() * bombs.length)];
        bombToMove.position.set(
            (Math.random() - 0.5) * 40,
            (Math.random() - 0.5) * 40,
            (Math.random() - 0.5) * 20
        );
    }
}

function onMouseClick(event) {
    if (isGameOver) return;
    const mouse = new THREE.Vector2( (event.clientX / window.innerWidth) * 2 - 1, -(event.clientY / window.innerHeight) * 2 + 1 );
    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObjects(gameObjects, true);

    if (intersects.length > 0) {
        let clickedObject = intersects[0].object;
        while (clickedObject.parent && !clickedObject.userData.type) clickedObject = clickedObject.parent;

        if (gameObjects.includes(clickedObject)) {
            if (clickedObject.userData.type === 'villain') {
                createSplash(clickedObject.position, 0xdc3545, 40);
                removeObject(clickedObject);
                gameOver();
            } else {
                if (clickSound) { clickSound.currentTime = 0; clickSound.play(); }
                createSplash(clickedObject.position, clickedObject.material.color);
                removeObject(clickedObject);
                updateScore(score + 1);
                spawnNewObject('normal');
                repositionRandomBomb();
            }
        }
    }
}

function removeObject(obj) {
    scene.remove(obj);
    gameObjects.splice(gameObjects.indexOf(obj), 1);
    if (obj.children.length > 0) {
        obj.traverse(child => { if (child.isMesh) { child.geometry.dispose(); child.material.dispose(); } });
    } else if (obj.isMesh) {
        obj.geometry.dispose();
        obj.material.dispose();
    }
}

function gameOver() {
    isGameOver = true;
    gameOverOverlay.classList.remove('hidden');
    // Remove all bombs from the scene so they don't clutter the game over screen
    const bombs = gameObjects.filter(obj => obj.userData.type === 'villain');
    bombs.forEach(removeObject);
    updateScore(0);
}

function updateScore(newScore) {
    score = newScore;
    scoreElement.textContent = `Score: ${score}`;
    if (score > highScore) {
        highScore = score;
        highScoreElement.textContent = `High Score: ${highScore}`;
        localStorage.setItem('cubeCollectorHighScore', highScore);
    }
    if (score > 0 && score % 20 === 0) {
        const level = score / 20;
        updateBackground(level);
    }
}

function loadHighScore() {
    const savedHighScore = localStorage.getItem('cubeCollectorHighScore') || 0;
    highScore = parseInt(savedHighScore, 10);
    highScoreElement.textContent = `High Score: ${highScore}`;
}

function restartGame() {
    isGameOver = false;
    gameOverOverlay.classList.add('hidden');
    while(gameObjects.length > 0) removeObject(gameObjects[0]);
    updateScore(0);
    updateBackground(0);
    setupInitialState();
}

// --- UTILITY & RENDER LOOP ---
function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
    requestAnimationFrame(animate);
    gameObjects.forEach(obj => { obj.rotation.x += 0.005; obj.rotation.y += 0.005; });
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.position.add(p.userData.velocity);
        p.userData.lifetime--;
        p.material.opacity = p.userData.lifetime / 100;
        if (p.userData.lifetime <= 0) {
            p.geometry.dispose(); p.material.dispose();
            scene.remove(p);
            particles.splice(i, 1);
        }
    }
    renderer.render(scene, camera);
}

init();