/*
  PROJECT MANAGEMENT — v5.3
  • Buttons column sits ~2 cm left of the meters.
  • Middle (NEGOTIATE) button stays centered with the ENERGY meter.
  • All layout math + safeguards from v5.2 retained.
*/

let game;

const COLORS = { sky:'#C2BFE0', storm:'#868AC3', sea:'#144474', cream:'#FEE1D0' };
const FONT_STACK = "Onest, system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

function setFont(weight, size){ drawingContext.font=`${weight??300} ${size??16}px ${FONT_STACK}`; }
function drawText(txt,x,y,opt){ opt=opt||{};
  textAlign(opt.alignH??LEFT, opt.alignV??BASELINE);
  fill(opt.col??30); setFont(opt.weight??300, opt.size??16); text(txt,x,y);
}
function smoothstep(t){ return t*t*(3-2*t); }
function clamp(v,a,b){ return max(a,min(b,v)); }
function shuffleArray(a){ for(let i=a.length-1;i>0;i--){ const j=Math.floor(random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } }
function lighten(hex,amt){ const c=color(hex); return color(min(255,red(c)+255*amt),min(255,green(c)+255*amt),min(255,blue(c)+255*amt)); }

function setup(){ createCanvas(windowWidth, windowHeight); textFont('Onest'); game=new Game(); }
function windowResized(){ resizeCanvas(windowWidth, windowHeight); game.computeLayout(true); }
function draw(){ background(COLORS.cream); game.update(); game.render(); }
function mousePressed(){ game.handleClick(mouseX,mouseY); }
function keyPressed(){
  if (key==='R'||key==='r'){ game=new Game(); return; }
  if (!game.started||game.over) return;
  if (key==='A'||key==='a') game.choose('ACCEPT');
  if (key==='N'||key==='n') game.choose('NEGOTIATE');
  if (key==='D'||key==='d') game.choose('DECLINE');
}

/* ==================== GAME ==================== */
class Game{
  constructor(){
    this.headerH=88;
    this.instrH=100;

    this.baseCard=240;   this.cardR=16;
    this.baseBtnW=190;   this.baseBtnH=58;
    this.baseMeterW=170; this.baseMeterH=48;

    // Spacing
    this.btnGap=42;
    this.meterGapBase=104;
    this.gap1=28;
    this.gap2Min=140;
    this.gap3=52;
    this.margin=60;

    this.computeLayout();

    this.started=true; this.over=false;
    this.round=1; this.maxRounds=10;

    this.sanity=80; this.energy=70; this.money=500;
    this.dSanity=this.sanity; this.dEnergy=this.energy; this.dMoney=this.money;

    this.deck=this.buildDeck();
    this.current=this.drawRequest();

    this.flipT=0; this.flipping=false;

    this.makeButtons();
    this.resolveLog=[];
  }

   makeButtons(){
    const btnRightOffset = 50; // distance from right edge of the canvas

    this.buttons = [
      new UIButton(width - this.btnW - btnRightOffset, this.btnYTop, this.btnW, this.btnH, 'accept', COLORS.sea, 'ACCEPT'),
      new UIButton(width - this.btnW - btnRightOffset, this.btnYTop + (this.btnH + this.btnGap), this.btnW, this.btnH, 'negotiate', COLORS.sea, 'NEGOTIATE'),
      new UIButton(width - this.btnW - btnRightOffset, this.btnYTop + 2 * (this.btnH + this.btnGap), this.btnW, this.btnH, 'decline', COLORS.sea, 'DECLINE'),
    ];
  }


  computeLayout(keepState){
    this.cardSide=this.baseCard;
    this.btnW=this.baseBtnW; this.btnH=this.baseBtnH;
    this.meterW=this.baseMeterW; this.meterH=this.baseMeterH;

    const playTop=this.headerH+this.instrH;
    const playH=height-playTop-40;
    const centerY=playTop+playH/2;

    const safeGapRight = max(this.gap2Min, floor(this.baseCard*0.85));
    const g1=max(this.gap1, 28);
    const g3=max(this.gap3, 40);

    const staticWidthsForButtonsAndMeters = safeGapRight + g3 + this.btnW + this.meterW;
    const availForCards = width - 2*this.margin - staticWidthsForButtonsAndMeters - g1;

    let cSize = min(this.baseCard, max(160, floor(availForCards/2)));
    if (2*cSize > availForCards){
      const scale = availForCards / (2*this.baseCard);
      cSize = floor(this.baseCard*scale);
    }

    const totalNeeded = 2*cSize + g1 + staticWidthsForButtonsAndMeters;
    if (totalNeeded > (width - 2*this.margin)){
      const scale = (width - 2*this.margin) / totalNeeded;
      cSize       = floor(cSize*scale);
      this.btnW   = floor(this.baseBtnW*scale);
      this.btnH   = max(44, floor(this.baseBtnH*scale));
      this.meterW = floor(this.baseMeterW*scale);
      this.meterH = max(40, floor(this.baseMeterH*scale));
    }
    this.cardSide = cSize;

    const safeGap2Now = max(this.gap2Min, floor(this.cardSide*0.85));
    this.meterGap = max(this.meterGapBase, this.meterH + 56);

    const totalRowW = 2*this.cardSide + g1 + safeGap2Now + g3 + this.btnW + this.meterW;
    const startX = max(this.margin, width/2 - totalRowW/2);

    this.backCard  = { x:startX, y:centerY - this.cardSide/2, w:this.cardSide, h:this.cardSide, r:this.cardR };
    this.frontCard = { x:startX + this.cardSide + g1, y:centerY - this.cardSide/2, w:this.cardSide, h:this.cardSide, r:this.cardR };

    // Meters
    this.meterX    = startX + 2*this.cardSide + g1 + safeGap2Now + this.btnW + g3;
    this.meterYTop = centerY - this.meterH - this.meterGap/2;

    const energyYTop    = this.meterYTop + this.meterGap;
    const energyCenterY = energyYTop + this.meterH/2;

    // === BUTTON ALIGNMENT (shifted right ~2 cm) ===
    const btnColumnRight = this.meterX - g3;
    const rightOffset = 75;  // move column right ≈2 cm visually
    const btnXByMeters   = btnColumnRight - this.btnW + rightOffset;
    const minBtnXFromCard = this.frontCard.x + this.frontCard.w + safeGap2Now;
    this.btnX = max(btnXByMeters, minBtnXFromCard);

    const midBtnTop = energyCenterY - this.btnH/2;
    this.btnYTop = midBtnTop - (this.btnH + this.btnGap);

    if (!keepState) this.makeButtons();
  }

  buildDeck(){
    const items=[
      { title:'Rush a new banner by tonight', s:-6, e:-5, m:+180 },
      { title:'Just one more revision?',      s:-2, e:-2, m:+60  },
      { title:'Add animation to the homepage', s:-4, e:-4, m:+140 },
      { title:'Can we squeeze in a blog page?', s:-5, e:-3, m:+120 },
      { title:'Swap brand colors across site', s:-3, e:-2, m:+120 },
      { title:'Long status call',              s:-2, e:-3, m:+20  },
      { title:'Migrate old-site content',      s:-4, e:-4, m:+150 },
      { title:'Accessibility fixes',           s:-2, e:-1, m:+130 },
    ];
    shuffleArray(items); return items;
  }

  drawRequest(){ if(this.deck.length===0) this.deck=this.buildDeck(); this.flipping=false; this.flipT=0; return this.deck.pop(); }

  update(){
    if(this.over) return;
    this.dSanity = lerp(this.dSanity, this.sanity, 0.12);
    this.dEnergy = lerp(this.dEnergy, this.energy, 0.12);
    this.dMoney  = lerp(this.dMoney,  this.money,  0.12);
    if(this.flipping){ this.flipT=min(1,this.flipT+0.06); if(this.flipT>=1) this.flipping=false; }
    if(this.sanity<=0||this.energy<=0) this.gameOver();
  }

  render(){
    this.renderHeader();
    this.renderInstructions();
    this.renderDeckAndCard();
    this.renderButtons();
    this.renderMeters();
    this.renderFooterLine();
    if(this.over) this.renderGameOver();
  }

  renderHeader(){
    noStroke(); fill(COLORS.sky); rect(0,0,width,this.headerH);
    drawText('Project Management', 24, 52, { size:min(42, 24 + width*0.016), weight:600, col:COLORS.sea });
  }

  renderInstructions(){
    textWrap(WORD);
    const txt="Each round, a client asks for something. Choose how to respond:\n• Accept — finish it now (earns money & happiness, costs sanity & adds scope).\n• Negotiate — reframe with a tactic (fees, timeline, swaps). Success isn’t guaranteed.\n• Decline — protect sanity; risks client happiness.";
    drawText(txt, 24, this.headerH + 28, { size:18, weight:300, col:COLORS.sea });
  }

  renderDeckAndCard(){
    const b=this.backCard; noStroke(); fill(COLORS.storm); rect(b.x,b.y,b.w,b.h,b.r);

    const f=this.frontCard, t=smoothstep(this.flipT);
    const cx=lerp(b.x+b.w/2, f.x+f.w/2, t), cy=lerp(b.y+b.h/2, f.y+b.h/2, t);
    const w=b.w,h=b.h,r=b.r; const showingFront=this.flipT>0.5, flipScale=cos(PI*this.flipT);

    push(); translate(cx,cy); rectMode(CENTER); scale(flipScale,1);
    if(!showingFront){ noStroke(); fill(COLORS.storm); rect(0,0,w,h,r); }
    else{ stroke(COLORS.sea); strokeWeight(2); fill(255); rect(0,0,w,h,r); }
    pop();

    if(showingFront){
      const pad=18, innerW=w-2*pad;
      push(); translate(cx-w/2+pad, cy-h/2+pad); textWrap(WORD);
      setFont(600, max(16, floor(20*w/240)));
      fill(COLORS.sea);
      text(this.current.title, 0, 0, innerW, 54);
      drawText('description of task', 0, 34, { size:16, weight:600, col:COLORS.sea, alignH:LEFT, alignV:TOP });
      const sY=62;
      drawText(`sanity: ${this.current.s}`, 0, sY, { size:16, weight:300, col:COLORS.sea });
      drawText(`energy: ${this.current.e}`, 0, sY+28, { size:16, weight:300, col:COLORS.sea });
      drawText(`money:  $${this.current.m}`, 0, sY+56, { size:16, weight:300, col:COLORS.sea });
      pop();
    }
  }

  renderButtons(){ this.buttons.forEach(b=>b.render()); }

  renderMeters(){
    const labels=['sanity','energy','money'];
    const values=[Math.round(this.dSanity), Math.round(this.dEnergy), `$${Math.round(this.dMoney)}`];
    let y=this.meterYTop;
    for(let i=0;i<3;i++){
      drawText(labels[i], this.meterX, y-28, { size:22, weight:600, col:COLORS.sea });
      stroke(COLORS.sea); strokeWeight(2); noFill();
      rect(this.meterX, y, this.meterW, this.meterH, 10);
      drawText(values[i], this.meterX + this.meterW - 10, y + this.meterH/2 + 6,
               { size:18, weight:300, col:COLORS.sea, alignH:RIGHT, alignV:CENTER });
      y += this.meterGap;
    }
  }

  renderFooterLine(){
    const y=height-22, last=this.resolveLog[this.resolveLog.length-1]||'—';
    drawText(`Activity: ${last}`, 24, y, { size:14, weight:300, col:COLORS.sea });
    drawText(`Round ${this.round}/${this.maxRounds}`, width-140, y, { size:14, weight:300, col:COLORS.sea, alignH:LEFT });
  }

  handleClick(mx,my){
    const b=this.backCard, f=this.frontCard;
    const leftZone=(mx>=b.x&&mx<=b.x+b.w&&my>=b.y&&my<=b.y+b.h);
    const flipZone=(mx>=f.x&&mx<=f.x+f.w&&my>=f.y&&my<=f.y+f.h);
    if(!this.flipping && this.flipT<1 && (leftZone||flipZone)){ this.flipping=true; return; }
    if(this.flipT>=1) for(const btn of this.buttons) if(btn.contains(mx,my)) this.choose(btn.action);
  }

  choose(action){
    if(this.flipT<1) return;
    let note='';
    if(action==='ACCEPT'){ this.sanity+=this.current.s; this.energy+=this.current.e; this.money+=max(0,this.current.m); note='Accepted.'; }
    if(action==='DECLINE'){ this.sanity=min(100,this.sanity+4); this.energy=max(0,this.energy-3); note='Declined.'; }
    if(action==='NEGOTIATE'){ const luck=random(-1,1); this.sanity+=this.current.s*0.5+luck; this.energy+=this.current.e*0.3+luck; this.money+=this.current.m*0.5; note='Negotiated.'; }
    this.resolveLog.push(`${note} Sanity ${this.sanity}| Energy ${this.energy}| $${this.money}`);
    this.sanity=clamp(this.sanity,0,100); this.energy=clamp(this.energy,0,100); this.money=max(0,this.money);
    this.round++; if(this.sanity<=0||this.energy<=0||this.round>this.maxRounds){ this.over=true; return; }
    this.current=this.drawRequest();
  }

  renderGameOver(){
    fill(255,255,255,238); rect(0,0,width,height);
    drawText('Game Over', width/2, height/2 - 18, { size:36, weight:600, col:COLORS.sea, alignH:CENTER, alignV:CENTER });
    drawText('Press R to restart', width/2, height/2 + 18, { size:18, weight:300, col:COLORS.sea, alignH:CENTER, alignV:CENTER });
  }
  gameOver(){ this.over=true; }
}

/* ============== UI BUTTON ============== */
class UIButton{
  constructor(x,y,w,h,label,colorHex,action){ this.x=x; this.y=y; this.w=w; this.h=h; this.label=label; this.col=colorHex; this.action=action; }
  contains(mx,my){ return mx>=this.x && mx<=this.x+this.w && my>=this.y && my<=this.y+this.h; }
  render(){
    const hover=this.contains(mouseX,mouseY);
    noStroke(); fill(hover?lighten(this.col,0.12):this.col);
    rect(this.x,this.y,this.w,this.h,12);
    drawText(this.label, this.x+this.w/2, this.y+this.h/2+2,
      { size:22, weight:600, col:255, alignH:CENTER, alignV:CENTER });
  }
}
