import type { ReactNode } from 'react'
import { Slider, SliderTrack } from 'react-aria-components'
import { Button, KnobThumb, Select, Switch } from './kit'

export function StudioRange({label,value,min,max,step,onChange,disabled=false,display}: {label:string;value:number;min:number;max:number;step:number;onChange:(v:number)=>void;disabled?:boolean;display?:string}) {
 return <Slider aria-label={label} value={value} minValue={min} maxValue={max} step={step} onChange={v=>onChange(v as number)} isDisabled={disabled} className="grid gap-0.5 data-[disabled]:opacity-40">
  <div className="flex justify-between gap-2 text-caption text-ink-muted"><span className="truncate">{label}</span><span className="tabular-nums text-ink">{display??value.toFixed(2)}</span></div>
  <SliderTrack className="relative h-6 w-full"><div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-round bg-fill-track"/><div className="absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-round bg-ink" style={{width:((value-min)/(max-min)*100)+'%'}}/><KnobThumb small/></SliderTrack>
 </Slider>
}
export function StudioButton({onClick,disabled,children,className,primary=false,pressed, ...rest}: {onClick?:()=>void;disabled?:boolean;children:ReactNode;className?:string;primary?:boolean;pressed?:boolean;'aria-label'?:string; 'aria-expanded'?:boolean;type?:'button'}) {
 return <Button {...rest} size="sm" variant={primary?'primary':pressed?'field':'quiet'} isDisabled={disabled} aria-pressed={pressed} onPress={onClick} className={className}>{children}</Button>
}
export function StudioSelect({value,onChange,options,label,disabled}: {value:string;onChange:(v:string)=>void;options:{value:string;label:string}[];label:string;disabled?:boolean}) {
 return <Select aria-label={label} value={value} onChange={onChange} options={options} isDisabled={disabled}/>
}
export function StudioSwitch({label,selected,onChange,disabled}: {label:ReactNode;selected:boolean;onChange:(v:boolean)=>void;disabled?:boolean}) {
 return <Switch isSelected={selected} onChange={onChange} isDisabled={disabled}>{label}</Switch>
}
