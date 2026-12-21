import {initialState,type State,type Storage} from './application.js';
import {requireDomain} from './core.js';

export class IndexedStore implements Storage {
  private readonly database:Promise<IDBDatabase>;
  constructor(name='snipar-local') {
    this.database = new Promise((resolve,reject)=>{
      const request = indexedDB.open(name,1);
      request.onupgradeneeded = () => request.result.createObjectStore('workspace');
      request.onsuccess = () => {
        request.result.onversionchange = () => request.result.close();
        resolve(request.result);
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Close other workspace tabs before opening this version.'));
    });
  }
  async read():Promise<State> { return this.transaction(s=>s,'readonly'); }
  async update<T>(apply:(state:State)=>T):Promise<T> { return this.transaction(apply,'readwrite'); }
  private async transaction<T>(apply:(state:State)=>T, mode:IDBTransactionMode):Promise<T> {
    const database = await this.database;
    return new Promise((resolve,reject)=>{
      const transaction = database.transaction('workspace',mode,mode==='readwrite' ? {durability:'strict'} : {});
      const store = transaction.objectStore('workspace');
      const read = store.get('current');
      let value:T;
      let cause:unknown;
      read.onsuccess = () => {
        try {
          const state:State = read.result ?? initialState();
          requireDomain(state.schemaVersion === 1,'UNSUPPORTED_VERSION','This workspace requires a newer Snipar.');
          value = apply(state);
          if (mode === 'readwrite') store.put(state,'current');
        } catch (error) {
          cause = error;
          transaction.abort();
        }
      };
      transaction.oncomplete = () => resolve(value);
      transaction.onabort = () => reject(cause ?? transaction.error);
    });
  }
}
