// Jalali <-> Gregorian conversion. A leaf (imports nothing) so pure modules such as narengi.js can
// use it without pulling in format.js, which imports i18n.js. Moved verbatim out of format.js
// (2026-11-23), which re-exports it, so every existing importer is unchanged.
export const jalali = {
  g2j(gy,gm,gd){const gdm=[31,28,31,30,31,30,31,31,30,31,30,31];let gy2=gy-1600,gm2=gm-1,gd2=gd-1;
    let n=365*gy2+Math.floor((gy2+3)/4)-Math.floor((gy2+99)/100)+Math.floor((gy2+399)/400);
    for(let i=0;i<gm2;i++)n+=gdm[i];if(gm2>1&&((gy%4===0&&gy%100!==0)||gy%400===0))n++;n+=gd2;
    let j=n-79,jnp=Math.floor(j/12053);j%=12053;let jy=979+33*jnp+4*Math.floor(j/1461);j%=1461;
    if(j>=366){jy+=Math.floor((j-1)/365);j=(j-1)%365;}
    const jdm=[31,31,31,31,31,31,30,30,30,30,30,29];let i=0;for(i=0;i<11&&j>=jdm[i];i++)j-=jdm[i];return[jy,i+1,j+1];},
  j2g(jy,jm,jd){let jy2=jy-979,jm2=jm-1,jd2=jd-1;
    let n=365*jy2+Math.floor(jy2/33)*8+Math.floor(((jy2%33)+3)/4);
    const jdm=[31,31,31,31,31,31,30,30,30,30,30,29];for(let i=0;i<jm2;i++)n+=jdm[i];n+=jd2;
    let g=n+79,gy=1600+400*Math.floor(g/146097);g%=146097;let leap=true;
    if(g>=36525){g--;gy+=100*Math.floor(g/36524);g%=36524;if(g>=365)g++;else leap=false;}
    gy+=4*Math.floor(g/1461);g%=1461;if(g>=366){leap=false;g--;gy+=Math.floor(g/365);g%=365;}
    const gdm=[31,28,31,30,31,30,31,31,30,31,30,31];let i=0;
    for(i=0;g>=gdm[i]+(i===1&&leap?1:0);i++)g-=gdm[i]+(i===1&&leap?1:0);return[gy,i+1,g+1];},
  daysIn(jy,jm){if(jm<=6)return 31;if(jm<=11)return 30;
    const r=[1,5,9,13,17,22,26,30];return r.includes(jy%33)?30:29;}
};
