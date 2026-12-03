import test from 'node:test';
import assert from 'node:assert/strict';
import { createRetryableRequest } from '../src/utils/retryableRequest.js';
test('deduplicates requests, evicts failures, and permits explicit refresh',async()=>{
 let count=0;const cache=createRetryableRequest(async()=>{if(++count===1)throw new Error('unavailable');return 1333.7;});
 const first=cache.read();assert.equal(cache.read(),first);await assert.rejects(first);
 assert.equal(await cache.read(),1333.7);assert.equal(count,2);assert.equal(await cache.read(),1333.7);assert.equal(count,2);
 cache.reset();assert.equal(await cache.read(),1333.7);assert.equal(count,3);
});
