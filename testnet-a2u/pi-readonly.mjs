// Read-only Pi Platform client. Never creates, signs or broadcasts payments.
export function createReadOnlyClient({apiKey, fetcher=fetch}) {
 if(typeof apiKey!=="string" || !apiKey.trim() || /[\r\n]/.test(apiKey)) throw new Error("API key required");
 return Object.freeze({
  async incompletePayments(){
   const response=await fetcher("https://api.minepi.com/v2/payments/incomplete_server_payments",{
    method:"GET",headers:{Authorization:"Key "+apiKey,Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(10000)
   });
   if(!response.ok) throw new Error("Pi API request failed: "+response.status);
   const body=await response.json();
   if(!Array.isArray(body.incomplete_server_payments)) throw new Error("Unexpected Pi API response");
   if(body.incomplete_server_payments.some(p=>p.network!=="Pi Testnet")) throw new Error("Unexpected network; stop and reconcile");
   return {count:body.incomplete_server_payments.length,networkVerified:body.incomplete_server_payments.length>0};
  }
 });
}
// Empty results cannot prove which network the API key belongs to.
