import test from 'node:test';
import assert from 'node:assert/strict';
import {PatientWorkspaceClient} from '../src/lib/patients/workspace-client.ts';
import {BookingClient} from '../src/lib/patients/booking-client.ts';
test('patient and booking clients call browser fetch without a class instance receiver',async()=>{
 let calls=0;
 async function browserFetch(){assert.equal(this,undefined);calls++;return Response.json({message:'sent'});}
 const patient=new PatientWorkspaceClient(browserFetch);
 const booking=new BookingClient(browserFetch);
 await patient.requestCode('09121234567');await booking.requestCode('09121234567');assert.equal(calls,2);
});
