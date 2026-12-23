// The hidden game (tap the logo five times), carried over unchanged from the current homepage.
(function () {
const body = document.body;
const logoTrigger = document.getElementById('logoTrigger');
let clickCount = 0;
let clickTimer;

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const gameOverlay = document.getElementById('gameOverlay');
const scoreVal = document.getElementById('scoreVal');
const warningScreen = document.getElementById('warningScreen');
const blastOverlay = document.getElementById('blastOverlay');

let gameActive = false;
let animationId;
let player = { x: 0, y: 0, r: 10, color: '#fff' };
let particles = [];
let score = 0;
let mouseX = 0;
let mouseY = 0;

logoTrigger.addEventListener('click', () => {
    clickCount++;
    clearTimeout(clickTimer);
    clickTimer = setTimeout(() => { clickCount = 0; }, 500);
    if (clickCount >= 5) {
        startGameSequence();
        clickCount = 0;
    }
});

function startGameSequence() {
    body.classList.add('active-game');
    gameOverlay.style.display = 'block';
    resizeCanvas();
    window.addEventListener('click', initGame, { once: true });
}

function initGame() {
    gameOverlay.style.display = 'none';
    gameActive = true;
    score = 0;
    particles = [];
    scoreVal.innerText = score;
    loop();
}

function triggerBlastAndRestart() {
    gameActive = false;
    cancelAnimationFrame(animationId);
    warningScreen.style.display = 'block';
    setTimeout(() => {
        blastOverlay.classList.add('active');
        setTimeout(() => {
            score = 20;
            scoreVal.innerText = score;
            particles = [];
            warningScreen.style.display = 'none';
            blastOverlay.classList.remove('active');
            setTimeout(() => {
                gameActive = true;
                loop();
            }, 2000);
        }, 3000);
    }, 1500);
}

function loop() {
    if (!gameActive) return;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'source-over';

    player.x += (mouseX - player.x) * 0.1;
    player.y += (mouseY - player.y) * 0.1;

    ctx.beginPath();
    ctx.arc(player.x, player.y, Math.max(5, player.r + (score / 10)), 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.shadowBlur = 20;
    ctx.shadowColor = '#fff';
    ctx.fill();
    ctx.shadowBlur = 0;

    if (Math.random() < 0.05) spawnParticle();

    particles.forEach((p, index) => {
        p.x += p.vx;
        p.y += p.vy;
        p.life--;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.type === 'good' ? '#00ffff' : '#ff0000';
        ctx.fill();

        const dist = Math.hypot(player.x - p.x, player.y - p.y);
        const playerRadius = Math.max(5, player.r + (score / 10));

        if (dist < playerRadius + p.r) {
            if (p.type === 'good') {
                score += 10;
            } else {
                if (score <= 0) {
                    triggerBlastAndRestart();
                    return;
                } else {
                    score = Math.max(0, score - 20);
                    canvas.style.transform = `translate(${Math.random()*10-5}px, ${Math.random()*10-5}px)`;
                    setTimeout(() => canvas.style.transform = 'none', 50);
                }
            }
            scoreVal.innerText = score;
            particles.splice(index, 1);
        }

        if (p.life <= 0) particles.splice(index, 1);
    });

    if (gameActive) animationId = requestAnimationFrame(loop);
}

function spawnParticle() {
    const type = Math.random() > 0.3 ? 'good' : 'bad';
    particles.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        vx: (Math.random() - 0.5) * 2,
        vy: (Math.random() - 0.5) * 2,
        r: Math.random() * 3 + 1,
        life: 200,
        type: type
    });
}

window.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
});

window.addEventListener('resize', resizeCanvas);
function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}

window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && gameActive) {
        gameActive = false;
        cancelAnimationFrame(animationId);
        body.classList.remove('active-game');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
});


})();
