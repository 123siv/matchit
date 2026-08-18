/* -------------------------------------------------------------
   CANDY RUSH DELUXE - HIGH PERFORMANCE MATCH-3 ENGINE
   Sequential laser slicing, dynamic plasma beams, board shake
   ------------------------------------------------------------- */

class CandyGame {
  constructor() {
    this.rows = 8;
    this.cols = 8;
    this.candyTypesCount = 6;
    
    this.board = [];
    this.boardElement = document.getElementById('game-board');
    this.particleEngine = new ParticleEngine('particle-canvas');

    this.currentLevel = 1;
    this.score = 0;
    this.moves = 20;
    this.combo = 1;
    this.isBusy = false;
    this.activeTool = null;
    
    this.objectives = {
      targetScore: 2500,
      jellyLeft: 0,
      collectTargets: {}
    };

    // Drag & Gesture State
    this.selectedCell = null;
    this.touchStartX = 0;
    this.touchStartY = 0;
    this.activeTouchCell = null;

    // Hint Timer
    this.hintTimer = null;
    this.currentHintCells = [];

    this.initDOM();
    this.loadLevel(1);
    this.setupEventListeners();
  }

  initDOM() {
    this.boardElement.innerHTML = '';
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const cellEl = document.createElement('div');
        cellEl.className = 'cell';
        cellEl.dataset.row = r;
        cellEl.dataset.col = c;
        this.boardElement.appendChild(cellEl);
      }
    }
  }

  loadLevel(levelNum) {
    this.currentLevel = levelNum;
    this.score = 0;
    this.combo = 1;
    this.activeTool = null;
    this.updateToolButtonsUI();

    if (levelNum === 1) {
      this.moves = 20;
      this.objectives = { targetScore: 2500, jellyLeft: 0, collectTargets: {} };
    } else if (levelNum === 2) {
      this.moves = 22;
      this.objectives = { targetScore: 3500, jellyLeft: 12, collectTargets: {} };
    } else if (levelNum === 3) {
      this.moves = 25;
      this.objectives = { targetScore: 4500, jellyLeft: 0, collectTargets: { 0: 12, 1: 12 } };
    } else {
      this.moves = 20;
      this.objectives = { targetScore: 6000, jellyLeft: 16, collectTargets: { 2: 15 } };
    }

    this.updateHUD();

    this.board = [];
    for (let r = 0; r < this.rows; r++) {
      this.board[r] = [];
      for (let c = 0; c < this.cols; c++) {
        const isJelly = (levelNum === 2 || levelNum === 4) && (
          (r >= 2 && r <= 5 && c >= 2 && c <= 5)
        );
        this.board[r][c] = {
          row: r,
          col: c,
          type: -1,
          special: null,
          jelly: isJelly,
          element: null
        };
      }
    }

    this.renderJellyTiles();
    this.generateInitialBoard();

    while (this.findMatches().length > 0 || !this.hasPossibleMoves()) {
      this.generateInitialBoard();
    }

    this.renderBoard();
    this.resetHintTimer();
  }

  renderJellyTiles() {
    const cells = this.boardElement.querySelectorAll('.cell');
    cells.forEach(cell => {
      const r = parseInt(cell.dataset.row);
      const c = parseInt(cell.dataset.col);
      if (this.board[r][c].jelly) {
        cell.classList.add('jelly');
      } else {
        cell.classList.remove('jelly');
      }
    });
  }

  generateInitialBoard() {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        let availableTypes = [0, 1, 2, 3, 4, 5];
        if (c >= 2 && this.board[r][c-1].type === this.board[r][c-2].type) {
          availableTypes = availableTypes.filter(t => t !== this.board[r][c-1].type);
        }
        if (r >= 2 && this.board[r-1][c].type === this.board[r-2][c].type) {
          availableTypes = availableTypes.filter(t => t !== this.board[r-1][c].type);
        }
        this.board[r][c].type = availableTypes[Math.floor(Math.random() * availableTypes.length)];
        this.board[r][c].special = null;
      }
    }
  }

  renderBoard() {
    const existingCandies = this.boardElement.querySelectorAll('.candy');
    existingCandies.forEach(el => el.remove());

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const cellData = this.board[r][c];
        if (cellData.type !== -1) {
          const candyEl = this.createCandyElement(cellData);
          this.positionCandyGPU(candyEl, r, c);
          this.boardElement.appendChild(candyEl);
          cellData.element = candyEl;
        }
      }
    }
  }

  createCandyElement(cellData) {
    const candyEl = document.createElement('div');
    candyEl.className = `candy candy-${cellData.type}`;
    if (cellData.special) candyEl.classList.add(cellData.special);

    const innerEl = document.createElement('div');
    innerEl.className = 'candy-inner';
    candyEl.appendChild(innerEl);

    candyEl.dataset.row = cellData.row;
    candyEl.dataset.col = cellData.col;

    return candyEl;
  }

  positionCandyGPU(el, row, col) {
    const percentX = col * 100;
    const percentY = row * 100;
    el.style.transform = `translate3d(${percentX}%, ${percentY}%, 0)`;
    el.dataset.row = row;
    el.dataset.col = col;
  }

  setupEventListeners() {
    this.boardElement.addEventListener('touchstart', (e) => this.handlePointerStart(e), { passive: false });
    this.boardElement.addEventListener('touchmove', (e) => this.handlePointerMove(e), { passive: false });
    this.boardElement.addEventListener('touchend', (e) => this.handlePointerEnd(e));

    this.boardElement.addEventListener('mousedown', (e) => this.handlePointerStart(e));
    window.addEventListener('mousemove', (e) => this.handlePointerMove(e));
    window.addEventListener('mouseup', (e) => this.handlePointerEnd(e));

    // Booster Controls
    document.getElementById('btn-hammer').addEventListener('click', () => {
      if (this.isBusy) return;
      this.activeTool = this.activeTool === 'hammer' ? null : 'hammer';
      this.updateToolButtonsUI();
      audioManager.playSwap();
    });

    document.getElementById('btn-shuffle').addEventListener('click', () => {
      if (this.isBusy) return;
      this.shuffleBoard();
    });

    document.getElementById('btn-colorbomb').addEventListener('click', () => {
      if (this.isBusy) return;
      this.placeRandomColorBomb();
    });

    // Audio Toggles
    document.getElementById('btn-sound').addEventListener('click', (e) => {
      const active = audioManager.toggleSfx();
      e.currentTarget.style.opacity = active ? '1' : '0.4';
    });

    document.getElementById('btn-music').addEventListener('click', (e) => {
      const active = audioManager.toggleBgm();
      e.currentTarget.style.opacity = active ? '1' : '0.4';
    });

    // Modals
    document.getElementById('btn-next-level').addEventListener('click', () => {
      this.hideModals();
      this.loadLevel(this.currentLevel + 1);
    });

    document.getElementById('btn-retry-level').addEventListener('click', () => {
      this.hideModals();
      this.loadLevel(this.currentLevel);
    });
  }

  updateToolButtonsUI() {
    const hammerBtn = document.getElementById('btn-hammer');
    if (this.activeTool === 'hammer') {
      hammerBtn.classList.add('active-tool');
    } else {
      hammerBtn.classList.remove('active-tool');
    }
  }

  getCandyFromEvent(e) {
    let clientX = e.clientX;
    let clientY = e.clientY;

    if (e.touches && e.touches.length > 0) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    }

    const targetEl = document.elementFromPoint(clientX, clientY);
    if (!targetEl) return null;

    const candyEl = targetEl.closest('.candy');
    if (!candyEl) return null;

    const r = parseInt(candyEl.dataset.row);
    const c = parseInt(candyEl.dataset.col);
    return { row: r, col: c, element: candyEl };
  }

  handlePointerStart(e) {
    if (this.isBusy) return;
    audioManager.init();
    this.clearHints();
    this.resetHintTimer();

    const candyData = this.getCandyFromEvent(e);
    if (!candyData) return;

    if (e.type === 'touchstart') e.preventDefault();

    if (this.activeTool === 'hammer') {
      this.useHammerOnCell(candyData.row, candyData.col);
      this.activeTool = null;
      this.updateToolButtonsUI();
      return;
    }

    this.touchStartX = e.touches ? e.touches[0].clientX : e.clientX;
    this.touchStartY = e.touches ? e.touches[0].clientY : e.clientY;
    this.activeTouchCell = candyData;

    if (this.selectedCell) {
      const r1 = this.selectedCell.row;
      const c1 = this.selectedCell.col;
      const r2 = candyData.row;
      const c2 = candyData.col;

      if (this.isAdjacent(r1, c1, r2, c2)) {
        this.clearSelection();
        this.attemptSwap(r1, c1, r2, c2);
        this.activeTouchCell = null;
        return;
      }
    }

    this.setSelection(candyData);
  }

  handlePointerMove(e) {
    if (!this.activeTouchCell || this.isBusy) return;

    let clientX = e.touches ? e.touches[0].clientX : e.clientX;
    let clientY = e.touches ? e.touches[0].clientY : e.clientY;

    const deltaX = clientX - this.touchStartX;
    const deltaY = clientY - this.touchStartY;
    const distance = Math.hypot(deltaX, deltaY);

    if (distance >= 22) {
      let targetRow = this.activeTouchCell.row;
      let targetCol = this.activeTouchCell.col;

      if (Math.abs(deltaX) > Math.abs(deltaY)) {
        targetCol += deltaX > 0 ? 1 : -1;
      } else {
        targetRow += deltaY > 0 ? 1 : -1;
      }

      if (this.isValidCell(targetRow, targetCol)) {
        const r1 = this.activeTouchCell.row;
        const c1 = this.activeTouchCell.col;
        this.clearSelection();
        this.attemptSwap(r1, c1, targetRow, targetCol);
      }

      this.activeTouchCell = null;
    }
  }

  handlePointerEnd(e) {
    this.activeTouchCell = null;
  }

  async useHammerOnCell(r, c) {
    this.isBusy = true;
    audioManager.playBomb();

    this.particleEngine.createBombExplosion(
      (c + 0.5) * (this.boardElement.clientWidth / 8),
      (r + 0.5) * (this.boardElement.clientWidth / 8)
    );

    this.destroyCell(r, c);
    await this.applyGravity();
    await this.refillTop();
    await this.processCascades();

    this.isBusy = false;
  }

  setSelection(candyData) {
    this.clearSelection();
    this.selectedCell = candyData;
    const cellObj = this.board[candyData.row][candyData.col];
    if (cellObj.element) {
      cellObj.element.classList.add('selected');
    }
  }

  clearSelection() {
    if (this.selectedCell) {
      const cellObj = this.board[this.selectedCell.row][this.selectedCell.col];
      if (cellObj && cellObj.element) {
        cellObj.element.classList.remove('selected');
      }
    }
    this.selectedCell = null;
  }

  isAdjacent(r1, c1, r2, c2) {
    return Math.abs(r1 - r2) + Math.abs(c1 - c2) === 1;
  }

  isValidCell(r, c) {
    return r >= 0 && r < this.rows && c >= 0 && c < this.cols;
  }

  async attemptSwap(r1, c1, r2, c2) {
    this.isBusy = true;
    audioManager.playSwap();

    await this.animateSwap(r1, c1, r2, c2);
    this.swapBoardData(r1, c1, r2, c2);

    const cell1 = this.board[r1][c1];
    const cell2 = this.board[r2][c2];

    if (cell1.special || cell2.special) {
      const isComboActivated = await this.checkSpecialCandyCombos(r1, c1, r2, c2);
      if (isComboActivated) {
        this.moves--;
        this.updateHUD();
        await this.processCascades();
        this.checkGameEnd();
        this.isBusy = false;
        this.resetHintTimer();
        return;
      }
    }

    const matches = this.findMatches();
    if (matches.length > 0) {
      this.moves--;
      this.combo = 1;
      this.updateHUD();
      await this.processCascades();
      this.checkGameEnd();
    } else {
      audioManager.playSwap();
      await this.animateSwap(r1, c1, r2, c2);
      this.swapBoardData(r1, c1, r2, c2);
    }

    this.isBusy = false;
    this.resetHintTimer();
  }

  async animateSwap(r1, c1, r2, c2) {
    const el1 = this.board[r1][c1].element;
    const el2 = this.board[r2][c2].element;

    if (!el1 || !el2) return;

    this.positionCandyGPU(el1, r2, c2);
    this.positionCandyGPU(el2, r1, c1);

    await this.waitMs(160);
  }

  swapBoardData(r1, c1, r2, c2) {
    const temp = { ...this.board[r1][c1] };
    
    this.board[r1][c1].type = this.board[r2][c2].type;
    this.board[r1][c1].special = this.board[r2][c2].special;
    this.board[r1][c1].element = this.board[r2][c2].element;

    this.board[r2][c2].type = temp.type;
    this.board[r2][c2].special = temp.special;
    this.board[r2][c2].element = temp.element;

    if (this.board[r1][c1].element) {
      this.board[r1][c1].element.dataset.row = r1;
      this.board[r1][c1].element.dataset.col = c1;
    }
    if (this.board[r2][c2].element) {
      this.board[r2][c2].element.dataset.row = r2;
      this.board[r2][c2].element.dataset.col = c2;
    }
  }

  async checkSpecialCandyCombos(r1, c1, r2, c2) {
    const cell1 = this.board[r1][c1];
    const cell2 = this.board[r2][c2];

    if (cell1.special === 'color-bomb' && cell2.special === 'color-bomb') {
      audioManager.playColorBomb();
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          this.destroyCell(r, c);
        }
      }
      return true;
    }

    if (cell1.special === 'color-bomb' || cell2.special === 'color-bomb') {
      const bombCell = cell1.special === 'color-bomb' ? cell1 : cell2;
      const targetCell = cell1.special === 'color-bomb' ? cell2 : cell1;
      const targetType = targetCell.type;

      audioManager.playColorBomb();
      this.destroyCell(bombCell.row, bombCell.col);

      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          if (this.board[r][c].type === targetType) {
            this.destroyCell(r, c);
          }
        }
      }
      return true;
    }

    if ((cell1.special === 'striped-h' || cell1.special === 'striped-v') &&
        (cell2.special === 'striped-h' || cell2.special === 'striped-v')) {
      audioManager.playLineBlast();
      this.triggerLineBlast(r1, c1, true);
      this.triggerLineBlast(r1, c1, false);
      return true;
    }

    return false;
  }

  findMatches() {
    const matchGroups = [];

    // Horizontal Matches
    for (let r = 0; r < this.rows; r++) {
      let matchLen = 1;
      for (let c = 0; c < this.cols; c++) {
        const checkNext = c < this.cols - 1 &&
          this.board[r][c].type !== -1 &&
          this.board[r][c].type === this.board[r][c+1].type;

        if (checkNext) {
          matchLen++;
        } else {
          if (matchLen >= 3) {
            const group = [];
            for (let i = 0; i < matchLen; i++) {
              group.push(this.board[r][c - i]);
            }
            matchGroups.push({ dir: 'h', cells: group });
          }
          matchLen = 1;
        }
      }
    }

    // Vertical Matches
    for (let c = 0; c < this.cols; c++) {
      let matchLen = 1;
      for (let r = 0; r < this.rows; r++) {
        const checkNext = r < this.rows - 1 &&
          this.board[r][c].type !== -1 &&
          this.board[r][c].type === this.board[r+1][c].type;

        if (checkNext) {
          matchLen++;
        } else {
          if (matchLen >= 3) {
            const group = [];
            for (let i = 0; i < matchLen; i++) {
              group.push(this.board[r - i][c]);
            }
            matchGroups.push({ dir: 'v', cells: group });
          }
          matchLen = 1;
        }
      }
    }

    return matchGroups;
  }

  async processCascades() {
    let hasMatches = true;

    while (hasMatches) {
      const matchGroups = this.findMatches();
      if (matchGroups.length === 0) {
        hasMatches = false;
        break;
      }

      audioManager.playPop(this.combo);

      if (this.combo >= 2) {
        const banners = ['SWEET!', 'DELICIOUS!', 'TASTY!', 'UNSTOPPABLE!', 'DIVINE!'];
        const chosenBanner = banners[Math.min(this.combo - 2, banners.length - 1)];
        this.particleEngine.addComboBanner(chosenBanner);
      }

      const specialSpawnRequests = [];
      matchGroups.forEach(group => {
        const len = group.cells.length;
        const middleCell = group.cells[Math.floor(len / 2)];

        if (len === 4) {
          specialSpawnRequests.push({
            row: middleCell.row,
            col: middleCell.col,
            special: group.dir === 'h' ? 'striped-h' : 'striped-v',
            type: middleCell.type
          });
        } else if (len >= 5) {
          specialSpawnRequests.push({
            row: middleCell.row,
            col: middleCell.col,
            special: 'color-bomb',
            type: middleCell.type
          });
        }
      });

      let pointsEarned = 0;
      const destroyedPositions = new Set();

      for (const group of matchGroups) {
        for (const cell of group.cells) {
          const posKey = `${cell.row},${cell.col}`;
          if (!destroyedPositions.has(posKey)) {
            destroyedPositions.add(posKey);
            pointsEarned += 60 * this.combo;

            if (this.objectives.collectTargets[cell.type] !== undefined) {
              this.objectives.collectTargets[cell.type] = Math.max(0, this.objectives.collectTargets[cell.type] - 1);
            }

            if (cell.special) {
              this.triggerSpecialCandyEffect(cell.row, cell.col, cell.special);
            }

            this.destroyCell(cell.row, cell.col);
          }
        }
      }

      this.score += pointsEarned;
      this.updateHUD();

      await this.waitMs(220);

      specialSpawnRequests.forEach(req => {
        this.board[req.row][req.col].type = req.type;
        this.board[req.row][req.col].special = req.special;
        const newEl = this.createCandyElement(this.board[req.row][req.col]);
        this.positionCandyGPU(newEl, req.row, req.col);
        this.boardElement.appendChild(newEl);
        this.board[req.row][req.col].element = newEl;
      });

      await this.applyGravity();
      await this.refillTop();

      this.combo++;
      await this.waitMs(120);
    }

    if (!this.hasPossibleMoves()) {
      await this.shuffleBoard();
    }
  }

  destroyCell(r, c) {
    const cell = this.board[r][c];
    if (cell.type === -1) return;

    const cellSize = this.boardElement.clientWidth / 8;
    const pixelX = (c + 0.5) * cellSize;
    const pixelY = (r + 0.5) * cellSize;

    const candyColors = ['#ff3366', '#2d8bff', '#10d07a', '#ffc800', '#a855f7', '#ff7e1d'];
    const color = candyColors[cell.type] || '#ffffff';

    this.particleEngine.createPopBurst(pixelX, pixelY, color);
    this.particleEngine.addFloatingText(`+${60 * this.combo}`, pixelX, pixelY);

    if (cell.jelly) {
      cell.jelly = false;
      this.objectives.jellyLeft = Math.max(0, this.objectives.jellyLeft - 1);
      const cellEl = this.boardElement.querySelector(`.cell[data-row="${r}"][data-col="${c}"]`);
      if (cellEl) cellEl.classList.remove('jelly');
    }

    if (cell.element) {
      cell.element.style.transform = `${cell.element.style.transform} scale(0)`;
      cell.element.style.opacity = '0';
      const el = cell.element;
      setTimeout(() => el.remove(), 120);
    }

    cell.type = -1;
    cell.special = null;
    cell.element = null;
  }

  triggerSpecialCandyEffect(r, c, specialType) {
    if (specialType === 'striped-h') {
      audioManager.playLineBlast();
      this.triggerLineBlast(r, c, true);
    } else if (specialType === 'striped-v') {
      audioManager.playLineBlast();
      this.triggerLineBlast(r, c, false);
    } else if (specialType === 'wrapped') {
      audioManager.playBomb();
      this.triggerAreaExplosion(r, c, 1);
    }
  }

  triggerLineBlast(r, c, isHorizontal) {
    const cellSize = this.boardElement.clientWidth / 8;
    
    // Spawn Dynamic Plasma Beam Animation on Canvas
    this.particleEngine.createLaserBeam(r, c, isHorizontal, cellSize);

    // Trigger Screen/Board Shake
    const shakeClass = isHorizontal ? 'shake-horizontal' : 'shake-vertical';
    this.boardElement.classList.add(shakeClass);
    setTimeout(() => this.boardElement.classList.remove(shakeClass), 280);

    // Sequential Travelling Slice Effect (center outward)
    if (isHorizontal) {
      for (let col = 0; col < this.cols; col++) {
        if (col !== c) {
          const delay = Math.abs(col - c) * 35;
          setTimeout(() => this.destroyCell(r, col), delay);
        }
      }
    } else {
      for (let row = 0; row < this.rows; row++) {
        if (row !== r) {
          const delay = Math.abs(row - r) * 35;
          setTimeout(() => this.destroyCell(row, c), delay);
        }
      }
    }
  }

  triggerAreaExplosion(r, c, radius = 1) {
    const cellSize = this.boardElement.clientWidth / 8;
    const pixelX = (c + 0.5) * cellSize;
    const pixelY = (r + 0.5) * cellSize;

    this.particleEngine.createBombExplosion(pixelX, pixelY);

    for (let row = Math.max(0, r - radius); row <= Math.min(this.rows - 1, r + radius); row++) {
      for (let col = Math.max(0, c - radius); col <= Math.min(this.cols - 1, c + radius); col++) {
        this.destroyCell(row, col);
      }
    }
  }

  async applyGravity() {
    let moved = false;

    for (let c = 0; c < this.cols; c++) {
      for (let r = this.rows - 1; r >= 0; r--) {
        if (this.board[r][c].type === -1) {
          for (let k = r - 1; k >= 0; k--) {
            if (this.board[k][c].type !== -1) {
              this.board[r][c].type = this.board[k][c].type;
              this.board[r][c].special = this.board[k][c].special;
              this.board[r][c].element = this.board[k][c].element;

              this.board[k][c].type = -1;
              this.board[k][c].special = null;
              this.board[k][c].element = null;

              if (this.board[r][c].element) {
                this.positionCandyGPU(this.board[r][c].element, r, c);
              }
              moved = true;
              break;
            }
          }
        }
      }
    }

    if (moved) await this.waitMs(140);
  }

  async refillTop() {
    let refilled = false;

    for (let c = 0; c < this.cols; c++) {
      for (let r = 0; r < this.rows; r++) {
        if (this.board[r][c].type === -1) {
          const randomType = Math.floor(Math.random() * this.candyTypesCount);
          this.board[r][c].type = randomType;
          this.board[r][c].special = null;

          const candyEl = this.createCandyElement(this.board[r][c]);
          candyEl.style.transform = `translate3d(${c * 100}%, -120%, 0)`;
          this.boardElement.appendChild(candyEl);
          this.board[r][c].element = candyEl;

          setTimeout(() => {
            this.positionCandyGPU(candyEl, r, c);
          }, 15);

          refilled = true;
        }
      }
    }

    if (refilled) await this.waitMs(180);
  }

  hasPossibleMoves() {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols - 1; c++) {
        this.swapBoardData(r, c, r, c + 1);
        const matches = this.findMatches();
        this.swapBoardData(r, c, r, c + 1);
        if (matches.length > 0) return { r1: r, c1: c, r2: r, c2: c + 1 };
      }
    }
    for (let c = 0; c < this.cols; c++) {
      for (let r = 0; r < this.rows - 1; r++) {
        this.swapBoardData(r, c, r + 1, c);
        const matches = this.findMatches();
        this.swapBoardData(r, c, r + 1, c);
        if (matches.length > 0) return { r1: r, c1: c, r2: r + 1, c2: c };
      }
    }
    return null;
  }

  resetHintTimer() {
    this.clearHints();
    if (this.hintTimer) clearTimeout(this.hintTimer);
    this.hintTimer = setTimeout(() => this.showMoveHint(), 4000);
  }

  showMoveHint() {
    const validMove = this.hasPossibleMoves();
    if (validMove && !this.isBusy) {
      const cell1 = this.board[validMove.r1][validMove.c1];
      const cell2 = this.board[validMove.r2][validMove.c2];
      if (cell1.element) cell1.element.classList.add('hint-pulse');
      if (cell2.element) cell2.element.classList.add('hint-pulse');
      this.currentHintCells = [cell1, cell2];
    }
  }

  clearHints() {
    this.currentHintCells.forEach(cell => {
      if (cell && cell.element) cell.element.classList.remove('hint-pulse');
    });
    this.currentHintCells = [];
  }

  async shuffleBoard() {
    audioManager.playShuffle();
    this.showBanner('NO MOVES - SHUFFLING!');

    const allCandies = [];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        allCandies.push({
          type: this.board[r][c].type,
          special: this.board[r][c].special
        });
      }
    }

    for (let i = allCandies.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [allCandies[i], allCandies[j]] = [allCandies[j], allCandies[i]];
    }

    let idx = 0;
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        this.board[r][c].type = allCandies[idx].type;
        this.board[r][c].special = allCandies[idx].special;
        idx++;
      }
    }

    this.renderBoard();
    await this.waitMs(500);
  }

  placeRandomColorBomb() {
    const r = Math.floor(Math.random() * this.rows);
    const c = Math.floor(Math.random() * this.cols);

    this.board[r][c].special = 'color-bomb';
    if (this.board[r][c].element) {
      this.board[r][c].element.remove();
    }
    const newEl = this.createCandyElement(this.board[r][c]);
    this.positionCandyGPU(newEl, r, c);
    this.boardElement.appendChild(newEl);
    this.board[r][c].element = newEl;

    audioManager.playColorBomb();
    this.showBanner('COLOR BOMB ADDED!');
  }

  showBanner(text) {
    const banner = document.getElementById('banner-overlay');
    banner.innerText = text;
    banner.classList.add('active');
    setTimeout(() => banner.classList.remove('active'), 1200);
  }

  updateHUD() {
    document.getElementById('level-number').innerText = this.currentLevel;
    document.getElementById('score-value').innerText = this.score.toLocaleString();
    
    const movesEl = document.getElementById('moves-value');
    movesEl.innerText = this.moves;

    if (this.moves <= 5) {
      movesEl.classList.add('low-moves');
    } else {
      movesEl.classList.remove('low-moves');
    }

    const targetScore = this.objectives.targetScore;
    const progressPct = Math.min(100, (this.score / targetScore) * 100);
    document.getElementById('progress-fill').style.width = `${progressPct}%`;

    document.getElementById('star-mark-1').classList.toggle('earned', progressPct >= 33);
    document.getElementById('star-mark-2').classList.toggle('earned', progressPct >= 66);
    document.getElementById('star-mark-3').classList.toggle('earned', progressPct >= 100);

    const objContainer = document.getElementById('objectives-hud');
    let objHtml = `Target: ${targetScore.toLocaleString()}`;

    if (this.objectives.jellyLeft > 0) {
      objHtml += ` | 🍬 Jelly: ${this.objectives.jellyLeft}`;
    }

    for (const [type, count] of Object.entries(this.objectives.collectTargets)) {
      if (count > 0) {
        const names = ['❤️', '💧', '⭐', '🍋', '🍇', '🍊'];
        objHtml += ` | ${names[type] || '🍬'}: ${count}`;
      }
    }

    objContainer.innerText = objHtml;
  }

  checkGameEnd() {
    const isScoreReached = this.score >= this.objectives.targetScore;
    const isJellyCleared = this.objectives.jellyLeft === 0;
    const isTargetsCollected = Object.values(this.objectives.collectTargets).every(count => count === 0);

    if (isScoreReached && isJellyCleared && isTargetsCollected) {
      this.showWinModal();
    } else if (this.moves <= 0) {
      this.showLoseModal();
    }
  }

  showWinModal() {
    audioManager.playWin();
    this.particleEngine.createConfetti();

    const targetScore = this.objectives.targetScore;
    const ratio = this.score / targetScore;
    const starCount = ratio >= 1.5 ? 3 : (ratio >= 1.0 ? 2 : 1);

    document.getElementById('modal-stars').innerHTML = `
      <span class="modal-star ${starCount >= 1 ? 'active' : ''}">★</span>
      <span class="modal-star ${starCount >= 2 ? 'active' : ''}">★</span>
      <span class="modal-star ${starCount >= 3 ? 'active' : ''}">★</span>
    `;

    document.getElementById('modal-score-final').innerText = this.score.toLocaleString();
    document.getElementById('modal-moves-left').innerText = this.moves;

    document.getElementById('victory-modal').classList.add('active');
  }

  showLoseModal() {
    audioManager.playLose();
    document.getElementById('defeat-modal').classList.add('active');
  }

  hideModals() {
    document.getElementById('victory-modal').classList.remove('active');
    document.getElementById('defeat-modal').classList.remove('active');
  }

  waitMs(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.game = new CandyGame();
});
