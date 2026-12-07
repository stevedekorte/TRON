// Development only (Shift-T with ?tuning=1): the tuning panel's enemy-AI choice,
// sliders for vehicle, camera, Recognizer flight, hearing and solar sailer values,
// rendering switches, Recognizer face tints, reset and export.
import {config,defaults} from '../game/config.js';
import {FLIGHT,FLIGHT_DEFAULTS} from '../simulation/flight.js';
import {HEARING,HEARING_DEFAULTS} from '../game/hearing.js';
import {SOLAR_SAILER,SOLAR_SAILER_DEFAULTS} from '../game/solar-sailer.js';
import {RECOGNIZER_TINTS} from '../game/recognizer-appearance.js';
import {saveAiPreference} from './ai-preference.js';

const RANGES={
  aiConfidence:[0,1,.05],acceleration:[4,20,.5],braking:[8,35,1],maxSpeed:[15,40,1],steering:[.4,2.5,.05],
  cameraDistance:[10,30,1],cameraHeight:[4,14,.5],cameraLag:[2,15,.5],fov:[45,85,1],enemySpeed:[10,45,1],
  bloom:[0,1,.05],fog:[.001,.009,.0002],renderScale:[.5,1,.1],targetFps:[30,120,10],
};
const FLIGHT_RANGES={
  turnRate:[.1,3,.02,'rad/s'],turnAcceleration:[.1,6,.05,'rad/s²'],maneuverSpeedMetersPerSecond:[1,6,.25,'m/s'],
  sidewaysSpeedRatio:[.1,1,.05,'×'],reverseSpeedRatio:[.1,1,.05,'×'],liftAcceleration:[2,30,1,'m/s²'],liftSpeed:[5,35,1,'m/s'],
};
const HEARING_RANGES={engineMovingRangeMeters:[40,200,5],cannonRangeMeters:[200,1200,25],explosionRangeMeters:[300,1600,25]};
const SOLAR_SAILER_RANGES={altitudeMeters:[400,1200,20],speedMetersPerSecond:[100,440,5],periodSeconds:[150,360,10],scale:[1,5,.25]};

export function setupDevelopmentTuningPanel({$,listen,session,getView,jev,start}){
  listen($('close-tuning'),'click',()=>{$('tuning').hidden=true;});
  $('enemy-ai').value=config.aiMode;
  $('ai-small-encounter').checked=config.aiSmallEncounter;
  listen($('apply-ai'),'click',()=>{
    config.aiMode=$('enemy-ai').value;
    config.aiSmallEncounter=$('ai-small-encounter').checked;
    saveAiPreference(config);
    session.configure('vehicle',{aiMode:config.aiMode,aiSmallEncounter:config.aiSmallEncounter});
    jev.resetScheduling();
    start();
  });
  const tuningFields=[
    ...Object.entries(SOLAR_SAILER_RANGES).map(([key,range])=>({key,range,target:SOLAR_SAILER,title:`Solar Sailer ${key}`})),
    ...Object.entries(HEARING_RANGES).map(([key,range])=>({key,range,target:HEARING,title:`Hearing ${key} (m)`})),
    ...Object.entries(RANGES).map(([key,range])=>({key,range,target:config,title:key})),
    ...Object.entries(FLIGHT_RANGES).map(([key,range])=>({key,range,target:FLIGHT,title:`Recognizer ${key} (${range[3]})`})),
  ];
  for(const {key,range:[min,max,stepSize],target,title} of tuningFields){
    const label=document.createElement('label');
    label.innerHTML=`<span>${title}</span><output>${target[key]}</output><input type="range" min="${min}" max="${max}" step="${stepSize}" value="${target[key]}">`;
    listen(label.querySelector('input'),'input',e=>{
      target[key]=Number(e.target.value);
      if(target!==SOLAR_SAILER)session.configure(target===config?'vehicle':target===FLIGHT?'flight':'hearing',{[key]:target[key]});
      label.querySelector('output').value=target[key];
      if(key==='renderScale')getView().resize();
    });
    $('sliders').append(label);
  }
  const aaControl=document.createElement('label');
  aaControl.innerHTML='<span>Adaptive antialiasing</span><input type="checkbox" checked>';
  listen(aaControl.querySelector('input'),'change',e=>{config.adaptiveAntialiasing=e.target.checked;getView().adaptiveAA.clear();});
  $('sliders').append(aaControl);
  const shadowControls=[];
  for(const [key,title] of [['diffuseGroundShadows','Diffuse wall shadows (floor + vehicles)'],['autoGroundShadowFallback','Automatic shadow performance fallback']]){
    const label=document.createElement('label');label.innerHTML=`<span>${title}</span><input type="checkbox">`;
    const input=label.querySelector('input');input.checked=config[key];
    listen(input,'change',()=>{config[key]=input.checked;});$('sliders').append(label);shadowControls.push({input,key});
  }
  const tintFields=document.createElement('fieldset');
  tintFields.innerHTML='<legend>Recognizer face tints</legend>';
  const tintInputs=[];
  for(const [key,title] of [['recognizerTintColor','Default'],['arenaPatrolTintColor','Arena patrol']]){
    const label=document.createElement('label');
    label.innerHTML=`<span>${title}</span><input type="color" aria-label="${title} face tint"><select aria-label="${title} tint preset">${Object.keys(RECOGNIZER_TINTS).map(name=>`<option>${name}</option>`).join('')}</select>`;
    const input=label.querySelector('input'),select=label.querySelector('select');
    const sync=()=>{input.value='#'+config[key].toString(16).padStart(6,'0');select.value=Object.keys(RECOGNIZER_TINTS).find(name=>RECOGNIZER_TINTS[name]===config[key])??'';};
    const change=color=>{config[key]=color;session.configure('vehicle',{[key]:color});sync();};
    listen(input,'input',()=>change(parseInt(input.value.slice(1),16)));
    listen(select,'change',()=>change(RECOGNIZER_TINTS[select.value]));
    sync();tintInputs.push(sync);tintFields.append(label);
  }
  $('sliders').after(tintFields);
  listen($('reset-tuning'),'click',()=>{
    Object.assign(config,defaults,{aiMode:config.aiMode,aiSmallEncounter:config.aiSmallEncounter});
    tintInputs.forEach(sync=>sync());
    Object.assign(SOLAR_SAILER,SOLAR_SAILER_DEFAULTS);
    Object.assign(FLIGHT,FLIGHT_DEFAULTS);
    Object.assign(HEARING,HEARING_DEFAULTS);
    session.configure('vehicle',config);
    session.configure('flight',FLIGHT);
    session.configure('hearing',HEARING);
    getView().resize();
    aaControl.querySelector('input').checked=config.adaptiveAntialiasing;
    for(const {input,key} of shadowControls)input.checked=config[key];
    [...$('sliders').children].slice(0,tuningFields.length).forEach((label,i)=>{
      const {target,key}=tuningFields[i],v=target[key];
      label.querySelector('input').value=v;
      label.querySelector('output').value=v;
    });
  });
  listen($('export-tuning'),'click',()=>navigator.clipboard.writeText(JSON.stringify({...config,recognizerFlight:FLIGHT,solarSailer:SOLAR_SAILER},null,2)));
}
