import {z} from 'zod';

// Provisional local working-set budgets, independent of entitlement.
export const maxPixels = 64_000_000;
export const maxBytes = 24 * 1024 * 1024;
export const maxProjectBytes = 64 * 1024 * 1024;
export const id = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/).refine(value => !Object.hasOwn(Object.prototype, value));
export const digest = z.string().regex(/^[a-f0-9]{64}$/);
const size = z.int().min(1);
export const dimensions = z.strictObject({width:size, height:size});
export const rect = z.strictObject({
  x:z.number().min(-32768).max(32768), y:z.number().min(-32768).max(32768),
  width:z.number().positive().max(32768), height:z.number().positive().max(32768)
});
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const geometry = {
  id, rect, rotation:z.number().min(-360).max(360), flipX:z.boolean(), flipY:z.boolean(),
  opacity:z.number().min(0).max(1), visible:z.boolean(), locked:z.boolean(),
  blend:z.enum(['source-over','multiply','screen','overlay','soft-light']).optional(),
  adjustments:z.strictObject({brightness:z.number().min(0).max(3),contrast:z.number().min(0).max(3),
    saturation:z.number().min(0).max(3),blur:z.number().min(0).max(40),
    preset:z.enum(['original','grayscale','sepia','vivid','warm','cool','vintage','high-contrast','invert'])}).optional()
};
const point=z.tuple([z.number().min(-2).max(3),z.number().min(-2).max(3)]);
export const layer = z.discriminatedUnion('kind', [
  z.strictObject({kind:z.literal('image'), ...geometry, asset:digest, crop:rect.optional()}),
  z.strictObject({kind:z.literal('text'), ...geometry, text:z.string().max(4000), color,
    font:digest.optional(),preset:id.optional(),
    weight:z.int().min(100).max(900).optional(),italic:z.boolean().optional(),
    spacing:z.number().min(-10).max(100).optional(),lineHeight:z.number().min(.6).max(4).optional(),
    outline:color.optional(),shadow:color.optional(),
    fontSize:z.number().min(1).max(512), align:z.enum(['left','center','right'])}),
  z.strictObject({kind:z.literal('drawing'),...geometry, tool:z.enum(['brush','pencil','highlight','line','arrow','rectangle','ellipse']),
    color, thickness:z.number().positive().max(128), filled:z.boolean(),
    points:z.array(point).min(1).max(2048), erasures:z.array(z.strictObject({points:z.array(point).min(1).max(1024),
      thickness:z.number().positive().max(128)})).max(48).optional()})
]);
export const mask = z.strictObject({id, rect, color});
export const project = z.strictObject({
  schemaVersion:z.literal(1), canvas:dimensions, background:color.nullable(),
  layers:z.array(layer), masks:z.array(mask)
}).refine(p => new Set(p.layers.map(l => l.id)).size === p.layers.length &&
  new Set(p.masks.map(m => m.id)).size === p.masks.length);
const imageMime = z.templateLiteral(['image/',z.string().regex(/^[a-z0-9][a-z0-9.+-]{0,40}$/)]);
const fontMime = z.enum(['font/ttf','font/otf','font/woff','font/woff2']);
export const resource = z.discriminatedUnion('kind',[
  z.strictObject({kind:z.literal('image'), id:digest, mime:imageMime, size:dimensions, bytes:z.int().min(1).max(maxBytes)}),
  z.strictObject({kind:z.literal('font'), id:digest, mime:fontMime, name:z.string().trim().min(1).max(100), bytes:z.int().min(1).max(maxBytes)})
]);
const stored = z.strictObject({meta:resource, data:z.base64().max(Math.ceil(maxBytes/3)*4)});
export const archive = z.strictObject({
  archiveVersion:z.literal(1), project, resources:z.array(stored)
});
const envelope = {apiVersion:z.literal(1), commandId:id, expectedRevision:z.int().nonnegative()};
const op = <T extends string,U extends z.ZodType>(type:T,payload:U) =>
  z.strictObject({...envelope,type:z.literal(type),payload});
const empty = z.strictObject({});
export const exportOptions = z.strictObject({size:dimensions, mime:imageMime, quality:z.number().min(0).max(1),
  fit:z.enum(['contain','stretch']), matte:color.nullable(),
  resampling:z.enum(['smooth','nearest']).default('smooth'),
  colorProfile:z.literal('srgb').default('srgb'), metadata:z.enum(['strip','retain-png-density']).default('strip'),
  metadataSourceId:digest.optional(), encoding:z.enum(['lossless','lossy']).optional()});
const candidate = z.strictObject({mime:imageMime,quality:z.number().min(0).max(1),encoding:z.enum(['lossless','lossy']).optional()});
const fidelity = z.strictObject({metric:z.enum(['psnr','ssim']),minimum:z.number().min(0).max(100)});
const profile = z.strictObject({id,name:z.string().trim().min(1).max(80),profileVersion:z.literal(1),options:exportOptions});
export const command = z.discriminatedUnion('type', [
  op('font.importBatch',z.strictObject({files:z.array(z.strictObject({
    data:stored.shape.data,name:z.string().min(1).max(100)
  })).min(1).max(64)})),
  op('font.remove',z.strictObject({id:digest})),
  op('project.create',z.strictObject({id,title:z.string().trim().min(1).max(100),
    image:z.strictObject({resourceId:digest,id}).optional()})),
  op('project.open',z.strictObject({id})),
  op('project.rename',z.strictObject({title:z.string().trim().min(1).max(100)})),
  op('resource.import',z.strictObject({data:stored.shape.data, name:z.string().max(100)})),
  op('resource.deliver',z.strictObject({resourceId:digest, destination:id, placement:id,
    focus:z.enum(['foreground','background','open-if-absent']), replace:z.boolean().default(false)})),
  op('inbox.clear',z.strictObject({slot:id})),
  op('canvas.bounds',z.strictObject({size:dimensions,background:color.nullable().optional(),x:z.int().min(-65536).max(65536),y:z.int().min(-65536).max(65536)})),
  op('canvas.set',z.strictObject({size:dimensions, background:color.nullable()})),
  op('layer.put',layer).extend({accommodateCanvas:z.literal(true).optional()}),
  op('layer.placeImage',z.strictObject({resourceId:digest,id,emptyOnly:z.boolean().optional()})),
  op('layer.placeBefore',z.strictObject({id,before:id})),
  op('layer.reorder',z.strictObject({id,target:z.enum(['front','back','forward','backward'])})),
  op('layer.remove',z.strictObject({id})),
  op('layer.move',z.strictObject({id, direction:z.union([z.literal(-1),z.literal(1)])})),
  op('redaction.put',mask),
  op('redaction.remove',z.strictObject({id})),
  op('history.undo',empty), op('history.redo',empty),
  op('backup.restore',archive),
  op('export.render',exportOptions.extend({compareSourceId:digest.optional()})),
  op('resource.original',z.strictObject({resourceId:digest})),
  op('image.inspect',z.strictObject({resourceId:digest})),
  op('image.analyze',z.strictObject({resourceId:digest})),
  op('image.compare',z.strictObject({
    sourceId:digest, target:z.union([z.strictObject({resourceId:digest}),z.strictObject({export:exportOptions})]),
    fidelity:z.boolean().default(false)
  })),
  op('export.estimate',exportOptions),
  op('export.batch',z.strictObject({outputs:z.array(exportOptions).min(2).max(8)})),
  op('export.optimize',z.strictObject({
    base:exportOptions.omit({mime:true,quality:true,encoding:true}), candidates:z.array(candidate).min(1).max(24),
    objective:z.enum(['smallest','highest-fidelity']), fidelity,
    byteBudget:z.int().positive().optional()
  })),
  op('quality.profile.create',profile),
  op('quality.profile.apply',z.strictObject({id}))

]);
export type Command = z.infer<typeof command>;
export type Project = z.infer<typeof project>;
export type Layer = z.infer<typeof layer>;
export type Stored = z.infer<typeof stored>;
export type Resource = z.infer<typeof resource>;
export type QualityProfile = z.infer<typeof profile>;
export type ExportOptions = z.infer<typeof exportOptions>;
export type Archive = z.infer<typeof archive>;
export type Output = {bytes:Uint8Array; mime:string; width:number; height:number; profile:string; digest:string};
export function canonical(value:unknown):string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '['+value.map(canonical).join(',')+']';
  const record = value as Record<string,unknown>;
  return '{'+Object.keys(record).filter(key => record[key] !== undefined).sort()
    .map(key => JSON.stringify(key)+':'+canonical(record[key])).join(',')+'}';
}
