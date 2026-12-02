// The error page's choices work like the program menu: a blinking cursor marks
// the selected one, Up/Down (or W/S) move it, Return or Space chooses, and the
// pointer selects on hover. The selection follows keyboard focus, so the native
// button behavior (Return clicks the focused button) is what chooses.
const NEXT=['ArrowDown','KeyS'],PREVIOUS=['ArrowUp','KeyW'];

export function setupErrorChoices(section){
  const choices=[...section.querySelectorAll('.error-choice')];
  const select=choice=>{for(const c of choices)c.setAttribute('aria-pressed',String(c===choice));};
  const listeners=[
    [section,'focusin',event=>{const choice=event.target.closest?.('.error-choice');if(choice)select(choice);}],
    [section,'keydown',event=>{
      const step=NEXT.includes(event.code)?1:PREVIOUS.includes(event.code)?-1:0;if(!step||!choices.length)return;
      event.preventDefault();event.stopPropagation();
      const current=Math.max(0,choices.findIndex(c=>c.getAttribute('aria-pressed')==='true'));
      choices[(current+step+choices.length)%choices.length].focus({preventScroll:true});
    }],
    ...choices.map(choice=>[choice,'pointerenter',()=>choice.focus({preventScroll:true})]),
  ];
  for(const [target,type,fn] of listeners)target.addEventListener(type,fn);
  return ()=>{for(const [target,type,fn] of listeners)target.removeEventListener(type,fn);};
}
