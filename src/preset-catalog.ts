export interface PresetFace {
  style:'normal'|'italic';
  weight:number;
  axes:Record<string,[number,number,number]>;
  path:string;
}
export interface PresetFamily {id:string;name:string;category:string;faces:PresetFace[]}
export const presetFamilies:PresetFamily[]=[];
