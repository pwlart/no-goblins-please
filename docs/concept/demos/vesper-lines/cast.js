/* Vesper Crossing. Original line figures in play-plane pixels, driven by scene time. */
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const floor = 409, walkingStride = 56;
  const ink = '#10212d', night = '#182431';
  const jade = '#48cdb1', pale = '#aeffe3', shade = '#498982';
  const copper = '#ce6d57', gold = '#edb76d', gleam = '#ffe4a3', bronze = '#a87a57';

  function ease(t, a, b) {
    const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
    return u * u * (3 - 2 * u);
  }

  function contact(draw, x, width, ground = floor) {
    draw.poly([[x-width, ground+1], [x-8, ground-1], [x+width, ground],
               [x+width+4, ground+2], [x-7, ground+4]], '#0b1524', .75);
  }

  // A planted foot moves backwards in body space at walking speed, so it
  // stays fixed on the stone. The swing rejoins it at the same velocity.
  function foot(distance, shift, stride = walkingStride, lift = 13) {
    const q = (distance / stride + shift) % 1;
    if (q < .5) return [stride * (.25 - q), 0];
    const u = 2 * q - 1;
    return [-stride / 4 + stride / 2 * (2 * ease(u, 0, 1) - u),
            -lift * Math.sin(Math.PI * u) ** 2];
  }

  function knee(hip, ankle, facing) {
    const dx = ankle[0] - hip[0], dy = ankle[1] - hip[1];
    const length = Math.max(.001, Math.hypot(dx, dy));
    const bend = facing * Math.sqrt(Math.max(0, 23 * 23 - length * length / 4));
    return [(hip[0] + ankle[0]) / 2 + bend * dy / length,
            (hip[1] + ankle[1]) / 2 - bend * dx / length];
  }

  function leg(d, hip, k, heel, toe, near, face) {
    const joints = [hip, k, heel, toe];
    d.line(joints, ink, 5);
    if (near) d.beam(joints, jade, 2.25, .92);
    else d.line(joints, shade, 1.85);
    if (near) {
      d.line([[k[0]+1.5*face, k[1]+2.5], [heel[0]+2*face, heel[1]-4]], pale, .9, .8);
      d.beam([heel, toe], pale, 1.25, .85);
    }
  }

  function courierBody(d, x, cy, face, t, lean = 0, tucked = false) {
    const breath = Math.sin(t * TAU / 4);
    // Fold the coat at the hips; the head keeps its proportions when the knees bend.
    const at = (u, v) => {
      const spine=Math.max(0,-v-38);
      return [x+u+lean*spine+(tucked?face*(.5*spine-7):0),cy+v+(tucked?.42*spine:0)];
    };
    const pt = (u, v) => at(u * face, v);
    const path = pts => pts.map(([u, v]) => pt(u, v));
    // The scarf streams behind the courier as two open, wind-bent ribbons.
    const wind = Math.sin(TAU * t / 3), gust = Math.cos(TAU * t / 4);
    const tail = lean ? 11 : 0;
    const scarf = path([[-5,-61],[-15,-61],[-24-tail*.3,-57+2*wind],
                         [-37-tail*.65,-59+3*gust],[-46-tail,-55+4*wind]]);
    d.line(scarf, copper, 3.2);
    d.line(path([[-17,-61],[-28,-63+2*wind],[-37,-62+2*gust]]), '#fb9a72', 1.35);

    // Only the coat and hood have an ink backing. The limbs remain open strokes.
    const coat = [at(-8,-60), at(4,-63), at(10,-53), at(5,-44),
                  at(10,-37), at(-4,-39), at(-11,-35), at(-7,-48)];
    d.poly(coat, ink);
    d.line([...coat, coat[0]], jade, 1.9);
    d.line([pt(5,-58), pt(-4,-47), pt(-7,-42)], pale, 1);
    d.line([at(-6,-43), at(4,-44), at(8,-43)], shade, 1.3);
    const headX = x + lean * 26 + (tucked ? 8 * face : 0);
    const px = v => headX + v * face;
    const headY = cy - 64 + breath * .45 + (tucked ? 16 : 0);
    const hood = [[headX-12,headY+1], [headX-10+face,headY-9], [headX-2-face*2,headY-17],
                  [headX+7,headY-16], [headX+13,headY-7], [headX+10,headY+1], [headX+2,headY+3]];
    d.poly(hood, ink); d.beam([...hood, hood[0]], jade, 1.85, .96);
    d.line([[px(-9),headY-7],[px(0),headY-13],[px(8),headY-11]], pale, 1.15);
    d.line([[px(-4),headY-5],[px(3),headY-8],[px(10),headY-7]], shade, 1.15);
    d.beam([[px(4),headY-5],[px(7.7),headY-6]], gleam, 1.85);
    d.line(path([[-9,-61],[-2,-59],[7,-62]]), '#ff9c78', 1.75);
  }

  function courier(d, x, distance, face, salute, t) {
    const cycle = TAU * distance / walkingStride;
    const bob = 1.8 * (1 - Math.cos(cycle * 2)) / 2;
    const hip = [x, floor - 39 - bob];
    const cy = floor - bob;
    const px = v => x + v * face;
    const pt = (u, v) => [px(u), cy + v];
    const path = pts => pts.map(([u, v]) => pt(u, v));
    contact(d, x, 24);

    // Keep the stance intact while turning the upper body to face home.
    for (let i = 0; i < 2; i++) {
      const [fx, fy] = foot(distance, i / 2);
      const h = [hip[0] + (i ? 2 : -2), hip[1]];
      const heel = [x + fx, floor + fy - 3], k = knee(h, heel, face);
      const toe = [heel[0] + 8 * face, heel[1] + 2.4];
      leg(d, h, k, heel, toe, i, face);
    }

    courierBody(d, x, cy, face, t);

    const arm = Math.sin(cycle) * 5;
    d.line(path([[-6,-56],[-12-arm,-48],[-10-arm,-40]]), shade, 2.3);
    const hand = pt(14 + .42*arm, -46 - 6*salute);
    const elbow = pt(3 - .4*arm, -43 - 3*salute);
    const tilt = face * (.27 + .06*Math.sin(cycle) - .18*salute);
    const dx = Math.sin(tilt), dy = -Math.cos(tilt);
    function fork(along, across=0) {
      return [hand[0]+along*dx+across*Math.cos(tilt), hand[1]+along*dy+across*dx];
    }
    d.line([fork(-32),fork(21)], ink, 3.8);
    d.line([fork(-32),fork(21)], jade, 1.7);
    d.beam([fork(29,-3.8),fork(22,-3.8),fork(19),fork(22,3.8),fork(29,3.8)], pale, 1.2);
    const nearArm = [pt(5,-56), elbow, hand];
    d.line(nearArm, ink, 4.8); d.beam(nearArm, pale, 1.6, .9);
    d.disc(hand[0], hand[1], 1.8, jade);
  }

  // The toe holds one point on the paving during stance. The rest of the stride
  // has an early heel recovery and an extended reach before the next landing.
  function runFoot(q, stride) {
    const stance = .30, half = stride * stance / 2;
    if (q < stance) return [half - q * stride, 0];
    const u = (q - stance) / (1 - stance);
    const arc = Math.sin(Math.PI * u);
    const fx = -half + stride * (ease(u, 0, 1) - (1 - stance) * u)
               - 17 * Math.sin(TAU * u) * arc;
    return [fx, -30 * arc * arc * (1.3 - .6 * u)];
  }

  globalThis.VesperRunner = function(d, r, view) {
    const camera = view.offset(1), x = r.x - camera, ground = r.y;
    const phase = r.phase, angle = TAU * phase;
    // The centre of mass sinks after landing and peaks between the footfalls.
    const lift = r.airborne || r.idle ? 0 : 2.5 - 3.2 * Math.cos(2 * angle - .9);
    const soft=r.crouched||r.sneaking;
    const cy=ground-(soft?lift*.15:lift)+(r.crouched?25:r.sneaking?6:0);
    const lean=(soft?.12:r.idle?.02:.28)+.2*r.throwPose;
    if (!r.airborne) contact(d, x, 20 - .6 * lift, ground);
    for (let side = 0; side < 2; side++) {
      const q = (phase + side / 2) % 1;
      const [fx, fy] = r.airborne ? (side ? [13, -12 - 7*r.tuck] : [-15,-2]) :
        r.idle ? (side ? [4,0] : [-8,-1]) :
        soft ? foot(phase*r.stride,side/2,r.stride,4.5) : runFoot(q, r.stride);
      const hip = [x + (side ? 2 : -2), cy - 39];
      const heel = [x + fx, ground - 3 + fy];
      const toe = [heel[0]+8+fy*.11, heel[1]+2.4-fy*.24];
      leg(d, hip, knee(hip, heel, 1), heel, toe, side, 1);
    }

    // The far arm counter-swings while the near hand is cocked for a throw.
    const swing = (soft?5:15) * Math.cos(angle) - 7 * r.throwPose;
    d.line([[x + lean*18 - 3, cy-56], [x-8-swing, cy-43],
            [x+4-swing*1.25, cy-49-swing*.24]], shade, 2.3);
    courierBody(d, x, cy, 1, view.t, lean, r.crouched);

    // Keep the wrist on the same point used for the first airborne frame.
    // Foreshorten the elbow as the wrist passes the shoulder in profile.
    const hand = [r.hand[0] - camera, r.hand[1]];
    const shoulder = [x+5+lean*18+(r.crouched?2:0), cy-56+(r.crouched?8:0)];
    const dx = hand[0]-shoulder[0], dy = hand[1]-shoulder[1];
    const len = Math.max(.001, Math.hypot(dx, dy));
    const bend = Math.sqrt(Math.max(0, 19*19 - len*len/4)) *
                 Math.tanh((dx - .15*dy) / 8);
    const elbow = [shoulder[0] + dx*.5 - bend*dy/len,
                   shoulder[1] + dy*.5 + bend*dx/len];
    const arm = [shoulder, elbow, hand];
    d.line(arm, ink, 4.8); d.beam(arm, pale, 1.8);
    if (r.weapon) globalThis.VesperAction.weapon(d, r.weapon, hand[0], hand[1], r.angle);
    d.disc(hand[0], hand[1], 2.1, jade);
  };

  function keeper(d, x, salute, t) {
    const breath = Math.sin(TAU*t/4);
    const swing = Math.sin(TAU*t/3) * .8;
    const h = floor - breath * .65;
    const path = pts => pts.map(([u,v]) => [x+u, h+v]);
    const line = (pts,c,w,a=1) => d.line(path(pts),c,w,a);
    const beam = (pts,c,w,a=1) => d.beam(path(pts),c,w,a);
    contact(d, x, 32);

    // Heavy, planted boots form a base for the narrow brass ribs of the coat.
    for (const [k, delta] of [[-1,-3],[1,1]]) {
      const footX = x + 12*k;
      d.line([[x+4*k,h-35],[footX+delta,h-18],[footX,floor-3],[footX-6,floor-1]],
             k<0 ? gold : bronze, 2.6);
      d.line([[footX-6,floor-1],[footX+3,floor-1]], gleam, 1.35);
    }
    const coat = [[-8,-67],[7,-67],[15,-57],[13,-43],[21+swing,-18],
                  [15,-21],[9,-19],[1,-28],[-9,-20],[-17,-22],[-10,-43],[-14,-54]];
    d.poly(path(coat), night);
    line([...coat,coat[0]], gold, 1.85);
    line([[3,-63],[6,-49],[5,-36],[12,-24]], bronze, 1.25);
    line([[-7,-61],[-5,-49],[-12,-27]], gold, 1.25);
    line([[-11,-45],[-2,-42],[11,-46]], bronze, 1.45);
    line([[7,-63],[16,-58],[24,-38],[17,-40]], bronze, 1.8);

    // The mask takes its silhouette from a bell, complete with crown and lip.
    const nod = salute * 2;
    const head = pts => pts.map(([u,v])=>[x+u + (v+69)*nod/50, h+v+nod]);
    const mask = [[-14,-68],[-11,-72],[-9,-80],[-6,-84],[3,-85],[8,-79],
                  [9,-73],[13,-69],[2,-66],[-8,-67]];
    d.poly(head(mask),night); d.beam(head([...mask,mask[0]]), gold, 1.8, .96);
    d.line(head([[-5,-84],[-4,-89],[0,-90],[2,-88],[2,-85]]), gold, 1.5);
    d.line(head([[-13,-70],[-4,-72],[7,-70]]), gleam, 1.1);
    d.beam(head([[-8,-76],[-4,-77]]), gleam, 1.7);
    line([[-2,-65],[-1,-61],[2,-64]], gold, 1.3);

    // The lifted hand and hook move as one. The lantern stays vertical on its chain.
    const grip = [-19 - 2*salute, -51 - 6*salute];
    const staff = pts => pts.map(([u,v])=>[u+grip[0],v+grip[1]]);
    line(staff([[5,34],[0,0],[-2,-20],[-6,-23],[-12,-21],[-13,-17]]), gold, 1.85);
    line([[-8,-57],[-15,-44-2*salute],grip], gleam, 2);
    const topX = grip[0]-13 + swing * .35, topY = grip[1]-12;
    const lamp = pts => pts.map(([u,v])=>[u+topX,v+topY]);
    line([[grip[0]-13,grip[1]-17],[topX,topY]], bronze, 1.1);
    const cage = lamp([[0,0],[4,3],[3,12],[0,15],[-3,12],[-4,3],[0,0]]);
    d.poly(path(cage),night);line(cage,gold,1.3);
    beam(lamp([[-.8,9],[0,5],[1,8],[.2,11],[-.8,9]]), '#ffc97c', 1.75, .9);
    line(lamp([[-4,3],[4,3]]),gleam,1);
  }

  const visit = {approach:.6, stop:9.5, depart:14.2, home:23.2,
    lift:8, raised:10, lower:11.8, lowered:13.2, startX:468, keeperX:1039};
  const walked = t => 504 * (ease(t,visit.approach,visit.stop) * (1-ease(t,visit.depart,visit.home)));
  globalThis.VesperCast = function(draw, view) {
    const t = ((view.t % 24) + 24) % 24, distance = walked(t);
    const face = 1 - 2*ease(t,12.7,14) + 2*ease(t,23.25,23.95);
    const salute = ease(t,visit.lift,visit.raised) * (1-ease(t,visit.lower,visit.lowered));
    const shift = view.offset(1);
    keeper(draw, visit.keeperX-shift, salute, t);
    courier(draw, visit.startX+distance-shift, distance, face, salute, t);
  };

  globalThis.VesperCast.visitSounds = (emit, steps) => {
    const x = t => visit.startX + walked(t);
    steps(visit.approach,visit.stop,x,walkingStride,.73);
    steps(visit.depart,visit.home,x,walkingStride,.73);
    emit(visit.lift,'lantern-lift',visit.keeperX-32);
    emit(visit.raised,'bell-greeting',x(visit.raised)+14);
    emit(visit.lowered,'lantern-lift',visit.keeperX-32,.52,.90);
  };
})();
