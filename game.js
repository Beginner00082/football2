const config = {
    type: Phaser.AUTO,
    width: 360, // VERTICALE per telefono
    height: 640, // VERTICALE
    parent: 'game',
    backgroundColor: '#2d5016',
    pixelArt: true,
    physics: {
        default: 'arcade',
        arcade: { debug: false }
    },
    scene: {
        preload: preload,
        create: create,
        update: update
    },
    scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH
    }
};

let game;
let gameStarted = false;
let matchTime = 90;

function createPlayerSprite(scene, key, shirtColor, skinColor) {
    let g = scene.make.graphics();
    g.fillStyle(skinColor, 1);
    g.fillRect(6, 0, 4, 4);
    g.fillStyle(0x000000, 1);
    g.fillRect(6, 0, 4, 2);
    g.fillStyle(shirtColor, 1);
    g.fillRect(4, 4, 8, 8);
    g.fillStyle(skinColor, 1);
    g.fillRect(2, 6, 2, 4);
    g.fillRect(12, 6, 2, 4);
    g.fillStyle(0x000000, 1);
    g.fillRect(5, 12, 6, 4);
    g.fillStyle(skinColor, 1);
    g.fillRect(5, 16, 2, 6);
    g.fillRect(9, 16, 2, 6);
    g.fillStyle(0x000000, 1);
    g.fillRect(4, 22, 3, 2);
    g.fillRect(9, 22, 3, 2);
    g.generateTexture(key, 16, 24);
}

let player, teammates = [], enemies = [], goalie1, goalie2;
let ball, ballShadow;
let keys, dpadInput = {up:0, down:0, left:0, right:0}, btnInput = {a:0, b:0};
let hasBallPlayer = null;
let controlledPlayer = null;
let scoreTeam1 = 0, scoreTeam2 = 0;
let scoreText, timeText, staminaBar, radar;
let playerStamina = 100, maxStamina = 100;
let canShoot = true, canPass = true;
let matchTimer;
let gamePhase = 'menu'; // menu, playing, goal, ended

function preload() {
    createPlayerSprite(this, 'player_blue', 0x0088ff, 0xffdbac);
    createPlayerSprite(this, 'player_red', 0xff0000, 0xffdbac);
    createPlayerSprite(this, 'goalie_yellow', 0xffff00, 0xffdbac);
    createPlayerSprite(this, 'goalie_green', 0x00ff00, 0xffdbac);

    let ballG = this.make.graphics();
    ballG.fillStyle(0xffffff, 1);
    ballG.fillCircle(4, 4, 4);
    ballG.lineStyle(1, 0x000000, 1);
    ballG.strokeCircle(4, 4, 4);
    ballG.generateTexture('ball', 8, 8);

    let shadowG = this.make.graphics();
    shadowG.fillStyle(0x000000, 0.3);
    shadowG.fillEllipse(4, 2, 8, 4);
    shadowG.generateTexture('shadow', 8, 4);
}

function create() {
    // CAMPO VERTICALE
    let field = this.add.graphics();
    field.fillStyle(0x3d8b3d, 1);
    field.fillRect(0, 0, 360, 640);

    // Erba a strisce
    field.fillStyle(0x4a9d4a, 1);
    for (let i = 0; i < 640; i += 40) {
        field.fillRect(0, i, 360, 20);
    }

    // Linee campo
    field.lineStyle(3, 0xffffff, 1);
    field.strokeRect(20, 40, 320, 560);
    field.lineBetween(20, 320, 340, 320);
    field.strokeCircle(180, 320, 50);
    field.fillCircle(180, 320, 4);

    // Aree rigore
    field.strokeRect(90, 40, 180, 100);
    field.strokeRect(90, 500, 180, 100);
    field.strokeRect(130, 40, 100, 40);
    field.strokeRect(130, 560, 100, 40);

    // Porte
    field.fillStyle(0xffffff, 1);
    field.fillRect(150, 35, 60, 5);
    field.fillRect(150, 600, 60, 5);

    // PALLA
    ballShadow = this.add.image(180, 322, 'shadow').setDepth(9);
    ball = this.physics.add.sprite(180, 320, 'ball');
    ball.setDamping(true);
    ball.setDrag(0.96);
    ball.setBounce(0.6);
    ball.setCollideWorldBounds(true);
    ball.setDepth(10);
    ball.body.setSize(8, 8);

    // SQUADRA BLU - TU - Formazione 2-1-1
    player = createPlayer.call(this, 180, 450, 'player_blue', true);
    controlledPlayer = player;

    teammates.push(createPlayer.call(this, 120, 400, 'player_blue', false));
    teammates.push(createPlayer.call(this, 240, 400, 'player_blue', false));
    teammates.push(createPlayer.call(this, 180, 350, 'player_blue', false));

    goalie1 = this.physics.add.sprite(180, 580, 'goalie_yellow');
    goalie1.setImmovable(true);
    goalie1.setDepth(5);

    // SQUADRA ROSSA - AI - Formazione 2-1-1
    enemies.push(createPlayer.call(this, 120, 240, 'player_red', false));
    enemies.push(createPlayer.call(this, 240, 240, 'player_red', false));
    enemies.push(createPlayer.call(this, 180, 290, 'player_red', false));
    enemies.push(createPlayer.call(this, 180, 190, 'player_red', false));

    goalie2 = this.physics.add.sprite(180, 60, 'goalie_green');
    goalie2.setImmovable(true);
    goalie2.setDepth(5);

    // COLLISIONI
    this.physics.add.collider(player, ball, () => takePossession(player), null, this);
    [...teammates,...enemies].forEach(p => {
        this.physics.add.collider(p, ball, () => takePossession(p), null, this);
    });

    // CONTROLLI
    keys = this.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE,X,Z');
    setupTouchControls.call(this);

    // UI
    scoreText = this.add.text(180, 15, 'BLU 0 - 0 ROSSI', {
        fontSize: '20px',
        fill: '#ffff00',
        fontFamily: 'Courier New',
        stroke: '#000',
        strokeThickness: 4
    }).setOrigin(0.5).setDepth(100);

    timeText = this.add.text(180, 625, "90'", {
        fontSize: '16px',
        fill: '#fff',
        fontFamily: 'Courier New',
        stroke: '#000',
        strokeThickness: 3
    }).setOrigin(0.5).setDepth(100);

    // Barra stamina
    this.add.rectangle(60, 625, 104, 14, 0x000000).setDepth(100);
    staminaBar = this.add.rectangle(60, 625, 100, 10, 0x00ff00).setDepth(101);
    this.add.text(10, 620, 'ENE', {
        fontSize: '10px',
        fill: '#fff',
        fontFamily: 'Courier New'
    }).setDepth(100);

    // Radar mini-mappa
    radar = this.add.graphics().setDepth(100);
    radar.x = 290;
    radar.y = 550;

    // MENU START
    document.getElementById('playBtn').onclick = () => {
        document.getElementById('menu').classList.add('hidden');
        document.getElementById('controls').style.display = 'block';
        startMatch.call(this);
    };
}

function createPlayer(x, y, texture, isControlled) {
    let p = this.physics.add.sprite(x, y, texture);
    p.setCollideWorldBounds(true);
    p.setDamping(true);
    p.setDrag(0.88);
    p.setDepth(5);
    p.speed = 160;
    p.isControlled = isControlled;
    p.role = 'field'; // field, defender, midfielder, attacker
    p.aiState = 'idle'; // idle, chase, return, support
    p.stamina = 100;
    p.body.setSize(12, 20);
    p.body.offset.y = 4;
    return p;
}

function startMatch() {
    gamePhase = 'playing';
    gameStarted = true;
    matchTimer = this.time.addEvent({
        delay: 1000,
        callback: () => {
            if (matchTime > 0 && gamePhase === 'playing') {
                matchTime--;
                timeText.setText(`${matchTime}'`);
                if (matchTime === 0) endMatch.call(this);
            }
        },
        loop: true
    });
}

function update() {
    if (!gameStarted || gamePhase!== 'playing') return;

    // CONTROLLO GIOCATORE
    handlePlayerControl.call(this);

    // AI COMPAGNI
    teammates.forEach((t, i) => {
        updateTeammateAI.call(this, t, i);
    });

    // AI NEMICI
    enemies.forEach((e, i) => {
        updateEnemyAI.call(this, e, i);
    });

    // AI PORTIERI
    updateGoalieAI.call(this, goalie1, true);
    updateGoalieAI.call(this, goalie2, false);

    // PALLA AL PIEDE
    if (hasBallPlayer) {
        let dist = Phaser.Math.Distance.Between(hasBallPlayer.x, hasBallPlayer.y, ball.x, ball.y);
        if (dist < 18) {
            let angle = hasBallPlayer.body.velocity.length() > 5?
                Math.atan2(hasBallPlayer.body.velocity.y, hasBallPlayer.body.velocity.x) :
                Phaser.Math.Angle.Between(hasBallPlayer.x, hasBallPlayer.y, ball.x, ball.y);
            ball.x = hasBallPlayer.x + Math.cos(angle) * 14;
            ball.y = hasBallPlayer.y + Math.sin(angle) * 14 + 2;
            ball.setVelocity(0, 0);
        } else {
            hasBallPlayer = null;
        }
    }

    // OMBRA PALLA
    ballShadow.x = ball.x;
    ballShadow.y = ball.y + 3;
    ballShadow.alpha = 0.4 + (ball.body.velocity.length() / 600);

    // GOL
    if (ball.y < 45 && ball.x > 150 && ball.x < 210) {
        goal.call(this, 2);
    }
    if (ball.y > 595 && ball.x > 150 && ball.x < 210) {
        goal.call(this, 1);
    }

    // STAMINA
    if (playerStamina < maxStamina) playerStamina += 0.15;
    staminaBar.width = (playerStamina / maxStamina) * 100;
    staminaBar.fillColor = playerStamina > 50? 0x00ff00 : playerStamina > 20? 0xffff00 : 0xff0000;

    // RADAR
    updateRadar.call(this);
}

function handlePlayerControl() {
    if (!controlledPlayer) return;

    let vx = 0, vy = 0;
    let currentSpeed = player.speed * (playerStamina / maxStamina);

    if (keys.LEFT.isDown || keys.A.isDown || dpadInput.left) vx = -1;
    if (keys.RIGHT.isDown || keys.D.isDown || dpadInput.right) vx = 1;
    if (keys.UP.isDown || keys.W.isDown || dpadInput.up) vy = -1;
    if (keys.DOWN.isDown || keys.S.isDown || dpadInput.down) vy = 1;

    if (vx!== 0 || vy!== 0) {
        let angle = Math.atan2(vy, vx);
        controlledPlayer.setVelocity(Math.cos(angle) * currentSpeed, Math.sin(angle) * currentSpeed);
        playerStamina -= 0.3;

        // Flip sprite
        if (vx < 0) controlledPlayer.flipX = true;
        if (vx > 0) controlledPlayer.flipX = false;
    } else {
        controlledPlayer.setVelocity(0, 0);
    }

    // TIRO - Tasto A
    if ((keys.SPACE.isDown || keys.Z.isDown || btnInput.a) && canShoot && hasBallPlayer === controlledPlayer) {
        shootBall.call(this, controlledPlayer);
    }

    // PASSAGGIO - Tasto B
    if ((keys.X.isDown || btnInput.b) && canPass && hasBallPlayer === controlledPlayer) {
        passBall.call(this, controlledPlayer);
    }

    // CAMBIO GIOCATORE se non hai palla
    if (!hasBallPlayer && (keys.SPACE.isDown || btnInput.a) && canShoot) {
        switchToNearestPlayer.call(this);
    }
}

function updateTeammateAI(t, index) {
    let distToBall = Phaser.Math.Distance.Between(t.x, t.y, ball.x, ball.y);
    let hasTeamBall = hasBallPlayer && (hasBallPlayer === player || teammates.includes(hasBallPlayer));

    if (hasBallPlayer === t) {
        // Ho la palla: vai verso porta avversaria
        this.physics.moveTo(t, 180, 60, 100);
        if (t.y < 200 && Phaser.Math.Between(0, 100) < 2) {
            shootBall.call(this, t);
        }
    } else if (!hasTeamBall && distToBall < 200) {
        // Palla libera: inseguila
        t.aiState = 'chase';
        this.physics.moveToObject(t, ball, 130);
    } else if (hasTeamBall) {
        // La mia squadra ha palla: supporto
        t.aiState = 'support';
        let targetX = player.x + (index - 1) * 60;
        let targetY = player.y - 80;
        if (Phaser.Math.Distance.Between(t.x, t.y, targetX, targetY) > 20) {
            this.physics.moveTo(t, targetX, targetY, 100);
        } else {
            t.setVelocity(0, 0);
        }
    } else {
        // Difesa: torna in posizione
        t.aiState = 'return';
        let homeX = 120 + (index * 60);
        let homeY = 450;
        this.physics.moveTo(t, homeX, homeY, 80);
    }
}

function updateEnemyAI(e, index) {
    let distToBall = Phaser.Math.Distance.Between(e.x, e.y, ball.x, ball.y);
    let hasEnemyBall = hasBallPlayer && (enemies.includes(hasBallPlayer) || hasBallPlayer === goalie2);

    if (hasBallPlayer === e) {
        // Ho la palla: attacco
        this.physics.moveTo(e, 180, 580, 110);
        if (e.y > 450 && Phaser.Math.Between(0, 100) < 3) {
            shootBall.call(this, e);
        }
    } else if (!hasEnemyBall && distToBall < 220) {
        // Insegui palla
        e.aiState = 'chase';
        this.physics.moveToObject(e, ball, 140);
    } else {
        // Difesa
        e.aiState = 'defend';
        let homeX = 120 + (index * 60);
        let homeY = 200;
        if (ball.y > 320) homeY = 350; // Arretra se palla in attacco
        this.physics.moveTo(e, homeX, homeY, 90);
    }
}

function updateGoalieAI(g, isPlayerTeam) {
    let goalX = 180;
    let targetY = Phaser.Math.Clamp(ball.y, isPlayerTeam? 560 : 60, isPlayerTeam? 600 : 100);
    let targetX = Phaser.Math.Clamp(ball.x, 140, 220);

    if (Phaser.Math.Distance.Between(g.x, g.y, targetX, targetY) > 8) {
        this.physics.moveTo(g, targetX, targetY, 100);
    } else {
        g.setVelocity(0, 0);
    }

    // Para se palla vicina
    if (Phaser.Math.Distance.Between(g.x, g.y, ball.x, ball.y) < 25 && ball.body.velocity.length() > 50) {
        let angle = Phaser.Math.Angle.Between(g.x, g.y, 180, 320);
        ball.setVelocity(Math.cos(angle) * 200, Math.sin(angle) * 200);
        hasBallPlayer = null;
    }
}

function takePossession(p) {
    if (hasBallPlayer) return;
    if (ball.body.velocity.length() < 100) {
        hasBallPlayer = p;
        ball.setVelocity(0, 0);

        // Se è il giocatore, diventa controllato
        if (teammates.includes(p)) {
            controlledPlayer = p;
            player.isControlled = false;
            p.isControlled = true;
        }
    }
}

function shootBall(shooter) {
    if (!hasBallPlayer || hasBallPlayer!== shooter) return;
    canShoot = false;
    hasBallPlayer = null;

    let isPlayerTeam = shooter === player || teammates.includes(shooter) || shooter === goalie1;
    let targetX = 180;
    let targetY = isPlayerTeam? 60 : 580;

    // Mira con imprecisione
    targetX += Phaser.Math.Between(-20, 20);
    targetY += Phaser.Math.Between(-10, 10);

    let angle = Phaser.Math.Angle.Between(ball.x, ball.y, targetX, targetY);
    let power = 450 + (shooter.stamina || 50);

    ball.setVelocity(Math.cos(angle) * power, Math.sin(angle) * power);
    if (shooter === player) playerStamina -= 20;

    this.cameras.main.shake(100, 0.008);
    this.time.delayedCall(500, () => { canShoot = true; });
}

function passBall(passer) {
    if (!hasBallPlayer || hasBallPlayer!== passer) return;
    canPass = false;

    // Trova compagno più vicino in avanti
    let isPlayerTeam = passer === player || teammates.includes(passer);
    let team = isPlayerTeam? [player,...teammates] : enemies;
    let nearest = null;
    let minDist = 9999;

    team.forEach(t => {
        if (t === passer) return;
        let dist = Phaser.Math.Distance.Between(passer.x, passer.y, t.x, t.y);
        let isForward = isPlayerTeam? t.y < passer.y : t.y > passer.y;
        if (dist < minDist && dist < 250 && dist > 40) {
            minDist = dist;
            nearest = t;
        }
    });

    if (nearest) {
        let angle = Phaser.Math.Angle.Between(ball.x, ball.y, nearest.x, nearest.y);
        ball.setVelocity(Math.cos(angle) * 280, Math.sin(angle) * 280);
        hasBallPlayer = null;
    }

    this.time.delayedCall(400, () => { canPass = true; });
}

function switchToNearestPlayer() {
    canShoot = false;
    let nearest = null;
    let minDist = 9999;

    teammates.forEach(t => {
        let dist = Phaser.Math.Distance.Between(t.x, t.y, ball.x, ball.y);
        if (dist < minDist) {
            minDist = dist;
            nearest = t;
        }
    });

    if (nearest && minDist < 150) {
        controlledPlayer.isControlled = false;
        controlledPlayer = nearest;
        nearest.isControlled = true;
    }

    this.time.delayedCall(300, () => { canShoot = true; });
}

function goal(team) {
    if (gamePhase!== 'playing') return;
    gamePhase = 'goal';

    if (team === 1) scoreTeam1++;
    else scoreTeam2++;

    scoreText.setText(`BLU ${scoreTeam1} - ${scoreTeam2} ROSSI`);

    // Reset posizioni
    ball.setPosition(180, 320);
    ball.setVelocity(0, 0);
    hasBallPlayer = null;

    player.setPosition(180, 450);
    teammates[0].setPosition(120, 400);
    teammates[1].setPosition(240, 400);
    teammates[2].setPosition(180, 350);

    enemies[0].setPosition(120, 240);
    enemies[1].setPosition(240, 240);
    enemies[2].setPosition(180, 290);
    enemies[3].setPosition(180, 190);

    // Effetto GOL
    this.cameras.main.flash(400, 255, 255, 0);
    this.cameras.main.shake(300, 0.02);

    let goalText = this.add.text(180, 320, 'GOOOOL!', {
        fontSize: '40px',
        fill: '#ffff00',
        fontFamily: 'Courier New',
        stroke: '#000',
        strokeThickness: 8
    }).setOrigin(0.5).setDepth(200);

    this.time.delayedCall(2500, () => {
        goalText.destroy();
        gamePhase = 'playing';
    });
}

function endMatch() {
    gamePhase = 'ended';
    gameStarted = false;

    let winner = scoreTeam1 > scoreTeam2? 'BLU VINCE!' :
                 scoreTeam2 > scoreTeam1? 'ROSSI VINCONO!' : 'PAREGGIO!';

    this.add.rectangle(180, 320, 360, 640, 0x000000, 0.85).setDepth(300);
    this.add.text(180, 280, winner, {
        fontSize: '36px',
        fill: '#ffff00',
        fontFamily: 'Courier New',
        stroke: '#000',
        strokeThickness: 6
    }).setOrigin(0.5).setDepth(301);
    this.add.text(180, 340, 'F5 PER RIGIOCARE', {
        fontSize: '18px',
        fill: '#fff',
        fontFamily: 'Courier New'
    }).setOrigin(0.5).setDepth(301);
}

function updateRadar() {
    radar.clear();
    radar.fillStyle(0x000000, 0.5);
    radar.fillRect(0, 0, 60, 80);
    radar.lineStyle(1, 0xffffff, 0.8);
    radar.strokeRect(0, 0, 60, 80);
    radar.lineBetween(0, 40, 60, 40);

    // Palla
    radar.fillStyle(0xffffff, 1);
    radar.fillCircle(ball.x / 6, ball.y / 8, 2);

    // Giocatore
    radar.fillStyle(0x0088ff, 1);
    radar.fillCircle(player.x / 6, player.y / 8, 2);
}

function setupTouchControls() {
    const btns = {
        upBtn: 'up', downBtn: 'down', leftBtn: 'left', rightBtn: 'right'
    };

    Object.keys(btns).forEach(id => {
        const btn = document.getElementById(id);
        const dir = btns[id];

        const start = (e) => {
            e.preventDefault();
            dpadInput[dir] = 1;
            btn.style.background = 'rgba(255,255,255,0.6)';
        };
        const end = (e) => {
            e.preventDefault();
            dpadInput[dir] = 0;
            btn.style.background = 'rgba(255,255,255,0.3)';
        };

        btn.addEventListener('touchstart', start);
        btn.addEventListener('touchend', end);
        btn.addEventListener('mousedown', start);
        btn.addEventListener('mouseup', end);
    });

    const shootBtn = document.getElementById('shootBtn');
    const passBtn = document.getElementById('passBtn');

    shootBtn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        btnInput.a = 1;
        shootBtn.style.transform = 'scale(0.9)';
        setTimeout(() => {
            btnInput.a = 0;
            shootBtn.style.transform = 'scale(1)';
        }, 150);
    });

    passBtn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        btnInput.b = 1;
        passBtn.style.transform = 'scale(0.9)';
        setTimeout(() => {
            btnInput.b = 0;
            passBtn.style.transform = 'scale(1)';
        }, 150);
    });
}

game = new Phaser.Game(config);
