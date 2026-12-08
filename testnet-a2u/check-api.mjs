import {createReadOnlyClient} from "./pi-readonly.mjs";
try {
 const result = await createReadOnlyClient({apiKey:process.env.PI_TESTNET_API_KEY}).incompletePayments();
 console.log("Pi API read succeeded.");
 console.log("Incomplete payments:",result.count);
 console.log("Network verified by returned payments:",result.networkVerified);
 if (!result.networkVerified) console.log("Empty results do not establish Testnet key scope.");
} catch {
 console.error("Pi API verification failed. Check credentials and API response schema locally.");
 process.exitCode=1;
}
