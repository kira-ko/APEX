// Generate team-colour variants from the approved, transparent runtime artwork.
const { spawnSync } = require('node:child_process');
const { writeFileSync, unlinkSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const input = 'docs/visual-references/engineer-neutral.png';
const decoded = spawnSync('ffmpeg', ['-v', 'error', '-i', input, '-vf', 'scale=640:640', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 4 * 640 * 640 + 10000 });
if (decoded.status !== 0 || decoded.stdout.length !== 640 * 640 * 4) throw Error('Could not decode engineer artwork');
const colors = {blue:'#639FE8', red:'#E64B50', teal:'#29B68D', violet:'#9875DF', yellow:'#E8C84A'};
for (const [name, hex] of Object.entries(colors)) {
    const data = Buffer.from(decoded.stdout);
    const rgb = [1,3,5].map(i => parseInt(hex.slice(i,i+2),16));
    for (let y=0;y<640;y++) for(let x=0;x<640;x++) {
        const i=(y*640+x)*4, [r,g,b] = [data[i],data[i+1],data[i+2]];
        if (data[i+3] === 0) { data[i]=data[i+1]=data[i+2]=0; continue; }
        // Restrict the mask to the headset accents and uniform, avoiding skin and hair.
        const region = (x>188 && x<225 && y>118 && y<170) || (x>180 && x<246 && y>240 && y<298) ||
            (x>255 && x<420 && y>335 && y<550);
        if (!region || r<100 || g<35 || g/r<0.24 || g/r>0.64 || b/r>0.32 || r<g*1.5) continue;
        const shade = Math.min(1, r/245);
        for(let c=0;c<3;c++) data[i+c]=Math.round(rgb[c]*shade);
    }
    const raw=join(tmpdir(),`apex-engineer-${name}.rgba`); writeFileSync(raw,data);
    const encoded=spawnSync('ffmpeg',['-y','-v','error','-f','rawvideo','-pixel_format','rgba','-video_size','640x640','-i',raw,'-frames:v','1','-c:v','libwebp','-lossless','1',`game/assets/characters/engineer-neutral-${name}.webp`]);
    unlinkSync(raw); if(encoded.status!==0) throw Error(encoded.stderr.toString());
}
