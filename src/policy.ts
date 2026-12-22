export type Capability = 'edit' | 'intake' | 'backup' | 'standard-export' | 'batch-export' | 'fidelity-metrics' | 'compression-optimization' | 'quality-profiles' | 'batch-analysis' | 'custom-fonts';
export type Entitlements = {
  version:1; generation:number; status:'free'|'verified'|'unknown'|'expired'|'revoked';
  grants:readonly Capability[]; provenance:string;
  identity?:{product:string; issuer:string; environment:string}; expiresAt?:number; refreshAfter?:number;
};
export interface EntitlementResolver {
  read():Promise<Entitlements>;
  subscribe?(listener:()=>void):()=>void;
}
export const freeResolver:EntitlementResolver = {
  async read() { return {version:1,generation:0,status:'free',grants:[],provenance:'offline-default'}; }
};
export const isFree = (capability:Capability) => (['edit','intake','backup','standard-export'] as Capability[]).includes(capability);
export class Policy {
  constructor(private readonly resolver = freeResolver,
    private readonly trust?:{product:string;issuer:string;environment:string;now:()=>number}) {}
  async allows(capability:Capability) {
    if (isFree(capability)) return true;
    const access = await this.resolver.read();
    const trust = this.trust;
    return Boolean(trust && access.status === 'verified' && access.identity?.product === trust.product &&
      access.identity.issuer === trust.issuer && access.identity.environment === trust.environment &&
      access.expiresAt !== undefined && access.expiresAt > trust.now() && access.grants.includes(capability));
  }
}
