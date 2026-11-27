/**
 * A new Clerk signup gets a FRESH Bellaquitas member profile only after
 * verified JWT and a separately enabled, post-cutover deployment flag.
 * It never imports, edits, promotes or deduplicates any legacy account.
 * Caller must verify the signed Clerk JWT before calling this module.
 */
const USER_ID=/^user_[A-Za-z0-9]{10,128}$/;

export async function findNativeClerkMember(env,clerkUserId) {
 if(!USER_ID.test(clerkUserId||""))return null;
 return env.DB.prepare(
  "SELECT p.id,p.name,p.role,p.member_code,p.points,p.lifetime_points,p.visits "+
  "FROM auth_clerk_registrations n JOIN profiles p ON p.id=n.profile_id "+
  "WHERE n.clerk_user_id=? LIMIT 1"
 ).bind(clerkUserId).first();
}

export async function selfRegisterClerkMember(env,clerkUserId) {
 // No signups before the owner has a separately verified and mapped
 // D1 administrator identity. Supports either recovered Google history or a
 // NEW administrator provisioned after recent real Clerk first-factor login.
 if(env?.CLERK_NATIVE_LOGIN_ENABLED!=="yes"||
    env?.CLERK_SELF_SIGNUP_ENABLED!=="yes"||
    (env?.CLERK_OWNER_AUTH_CONFIRMED!=="yes"&&
     env?.CLERK_OWNER_GOOGLE_BOUND!=="yes"))return null;
 if(env.SITE_MODE==="production"&&env.CLERK_OWNER_AUTH_CONFIRMED!=="yes")return null;
 if(!USER_ID.test(clerkUserId||""))return null;
 if(typeof env.DB?.prepare!=="function"||typeof env.DB?.batch!=="function")return null;

 // Do not seed the original owner's existing D1 profile as a new member.
 // A boolean deployment flag is not proof: require the owner ID and the
 // actually verified Google->admin linkage in D1 on every new enrollment.
 const ownerId=env.CLERK_OWNER_USER_ID;
 if(!USER_ID.test(ownerId||"")||clerkUserId===ownerId)return null;
 let owner;
 try{
  if(env.SITE_MODE!=="production")owner=await env.DB.prepare(
   "SELECT 1 AS verified FROM auth_clerk_links l "+
   "JOIN profiles p ON p.id=l.profile_id "+
   "JOIN auth_identity_links old ON old.profile_id=l.profile_id "+
   "AND old.provider='google' AND old.provider_subject=l.evidence_subject "+
   "WHERE l.clerk_user_id=? AND l.link_method='migration_confirmed' "+
   "AND l.evidence_provider='google' AND l.verified_at IS NOT NULL "+
   "AND p.role='admin' LIMIT 1"
  ).bind(ownerId).first();
  if(!owner){
   // Owner may have chosen a NEW admin profile rather than their old one.
   // The bootstrap table is inserted only after a verified Google login.
   owner=await env.DB.prepare(
    "SELECT 1 AS verified FROM auth_clerk_owner_admins b "+
    "JOIN profiles p ON p.id=b.profile_id "+
    "WHERE b.clerk_user_id=? AND p.role='admin' "+(env.SITE_MODE==="production"?
     "AND b.evidence_type='clerk_recent_verified_session' AND b.signed_in_at_ms>0 ":"")+"LIMIT 1"
   ).bind(ownerId).first();
  }
 }catch{return null;}
 if(!owner)return null;

 const existing=await findNativeClerkMember(env,clerkUserId);
 if(existing)return existing;
 // Never treat a pending legacy link as an invitation to open a second
 // account, and never use email or user-supplied role as identity evidence.
 const legacy=await env.DB.prepare(
  "SELECT 1 AS present FROM auth_clerk_links WHERE clerk_user_id=? LIMIT 1"
 ).bind(clerkUserId).first();
 if(legacy)return null;

 const id=crypto.randomUUID();
 const memberCode="MBR-"+id.replace(/-/g,"").slice(0,10).toUpperCase();
 try{
  await env.DB.batch([
   env.DB.prepare(
    "INSERT INTO profiles(id,name,role,member_code,points,lifetime_points,visits) "+
    "VALUES (?,'Socio Bellaquitas','socio',?,0,0,0)"
   ).bind(id,memberCode),
   env.DB.prepare(
    "INSERT INTO auth_clerk_registrations(clerk_user_id,profile_id) VALUES (?,?)"
   ).bind(clerkUserId,id)
  ]);
 }catch{
  // Another identical signup could have won; atomically rolled-back batches
  // do not leave orphaned profiles. Never auto-resolve to a legacy profile.
  return findNativeClerkMember(env,clerkUserId);
 }
 return findNativeClerkMember(env,clerkUserId);
}
