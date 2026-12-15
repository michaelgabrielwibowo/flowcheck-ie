//! Bounded scene inputs and a closed-form sliding-block reference solver.
#[derive(Clone,Copy,Debug)]
pub struct Ramp { pub length:f64,pub angle_deg:f64,pub mass:f64,pub gravity:f64,pub mu_s:f64,pub mu_k:f64 }
#[derive(Clone,Copy,Debug)]
pub struct Sample { pub t:f64,pub distance:f64,pub speed:f64,pub acceleration:f64,
 pub normal:f64,pub friction:f64,pub kinetic:f64,pub dissipated:f64,pub drop_energy:f64,
 pub end_time:Option<f64>, pub static_contact:bool }
impl Ramp {
 pub fn sample(self,t:f64)->Option<Sample>{
   let Self{length,angle_deg,mass,gravity,mu_s,mu_k}=self;
   if !(0.05..=100.).contains(&length)||!(0.0..=85.).contains(&angle_deg)
      ||!(0.01..=100000.).contains(&mass)||!(0.01..=100.).contains(&gravity)
      ||!(0.0..=2.).contains(&mu_s)||!(0.0..=mu_s).contains(&mu_k)||!(0.0..=3600.).contains(&t){return None;}
   let (sin,cos)=angle_deg.to_radians().sin_cos();
   let normal=mass*gravity*cos;
   let drive=gravity*sin;
   let diff=sin-mu_s*cos;
   // At numerical equality prefer the static idealization; tolerance is dimensionless.
   let static_contact=diff<=1e-12;
   let a=if static_contact{0.}else{gravity*(sin-mu_k*cos)};
   let end_time=(!static_contact).then(||(2.*length/a).sqrt());
   let dt=end_time.map_or(t,|end|t.min(end));
   let distance=if end_time.is_some_and(|end|t>=end){length}else{0.5*a*dt*dt};
   let speed=a*dt;
   let friction=if static_contact{mass*drive}else{mu_k*normal};
   Some(Sample{t:dt,distance,speed,acceleration:a,normal,friction,kinetic:0.5*mass*speed*speed,
     dissipated:friction*distance,drop_energy:mass*drive*distance,end_time,static_contact})
 }
}
#[no_mangle]
pub extern "C" fn ramp_value(field:u32,length:f64,angle_deg:f64,mass:f64,gravity:f64,mu_s:f64,mu_k:f64,t:f64)->f64{
 let Some(s)=(Ramp{length,angle_deg,mass,gravity,mu_s,mu_k}).sample(t) else {return f64::NAN;};
 match field {0=>s.distance,1=>s.speed,2=>s.acceleration,3=>s.normal,4=>s.friction,
   5=>s.kinetic,6=>s.dissipated,7=>s.drop_energy,8=>s.end_time.unwrap_or(-1.),
   9=>if s.static_contact {1.} else {0.},10=>s.t,_=>f64::NAN}
}

const BYTE_LIMIT:usize=262_144;
const VERT_LIMIT:usize=4096;
const EDGE_LIMIT:usize=8192;
#[derive(Default,Debug)]
pub struct Wire { pub verts:Vec<[f64;3]>, pub edges:Vec<[usize;2]> }
pub fn parse_obj(content:&[u8])->Result<Wire,i32>{
 if content.len()>BYTE_LIMIT {return Err(-2);}
 let s=std::str::from_utf8(content).map_err(|_|-1i32)?.trim_start_matches('\u{FEFF}');
 let mut w=Wire::default();
 for line in s.lines(){
   if line.len()>2048 {return Err(-2);}
   let mut fields=line.split('#').next().unwrap_or("").split_ascii_whitespace();
   match fields.next(){
     Some("v")=>{
       if w.verts.len()>=VERT_LIMIT{return Err(-2);}
       let mut p=[0.;3];
       for x in &mut p{
         let value:f64=fields.next().ok_or(-1i32)?.parse().map_err(|_|-1i32)?;
         if !(-1e9..=1e9).contains(&value) {return Err(-1);}
         *x=value;
       }
       w.verts.push(p);
     },
     Some("f")=>{
       let mut face=Vec::new();
       for field in fields{
         if face.len()>=64{return Err(-2);}
         let raw:i64=field.split('/').next().unwrap_or("").parse().map_err(|_|-1i32)?;
         let n=w.verts.len() as i64;
         let i=if raw<0{n.checked_add(raw).ok_or(-1i32)?}else{raw.checked_sub(1).ok_or(-1i32)?};
         if !(0..n).contains(&i){return Err(-1);}
         face.push(i as usize);
       }
       if face.len()<3{return Err(-1);}
       if w.edges.len()+face.len()>EDGE_LIMIT{return Err(-2);}
       for i in 0..face.len(){w.edges.push([face[i],face[(i+1)%face.len()]]);}
     },
     Some("curv"|"curv2"|"surf"|"cstype"|"call")=>return Err(-1),
     _=>{}, // Material/texture metadata has no effect and is never fetched.
   }
 }
 if w.verts.len()<3||w.edges.is_empty(){return Err(-1);}
 Ok(w)
}

use std::cell::RefCell;
#[derive(Default)]
struct MeshExchange { bytes:Vec<u8>, mesh:Wire }
thread_local!{static GEO:RefCell<MeshExchange>=RefCell::new(MeshExchange::default());}
#[no_mangle]
pub extern "C" fn mesh_reset()->i32{GEO.with(|g|*g.borrow_mut()=MeshExchange::default());0}
#[no_mangle]
pub extern "C" fn mesh_byte(v:u32)->i32{
 GEO.with(|g|{
   let mut g=g.borrow_mut();
   if v>255||g.bytes.len()>=BYTE_LIMIT{return -2;}
   g.bytes.push(v as u8);0
 })
}
#[no_mangle]
pub extern "C" fn mesh_parse()->i32{
 GEO.with(|g|{
   let mut g=g.borrow_mut();
   g.mesh=Wire::default();
   match parse_obj(&g.bytes){Ok(w)=>{g.mesh=w;0},Err(e)=>e}
 })
}
#[no_mangle]
pub extern "C" fn mesh_count(field:u32)->u32{GEO.with(|g|{
 let g=g.borrow();match field{0=>g.mesh.verts.len() as u32,1=>g.mesh.edges.len() as u32,_=>0}
})}
#[no_mangle]
pub extern "C" fn mesh_coord(i:u32,j:u32)->f64{GEO.with(|g|g.borrow().mesh.verts.get(i as usize).and_then(|p|p.get(j as usize)).copied().unwrap_or(f64::NAN))}
#[no_mangle]
pub extern "C" fn mesh_edge(i:u32,j:u32)->i32{GEO.with(|g|g.borrow().mesh.edges.get(i as usize).and_then(|p|p.get(j as usize)).map_or(-1,|&v|v as i32))}

#[cfg(test)]
mod tests {
 use super::*;
 fn ramp()->Ramp {Ramp{length:4.,angle_deg:30.,mass:2.,gravity:9.81,mu_s:0.30,mu_k:0.20}}
 #[test] fn no_integration_error_at_boundary(){
   let r=ramp();let t=r.sample(0.).unwrap().end_time.unwrap();
   let s=r.sample(t+10.).unwrap();
   assert_eq!(s.distance,4.); assert_eq!(s.t,t);
   assert!((s.speed*s.speed-2.*s.acceleration*r.length).abs()<1e-10);
 }
 #[test] fn kinetic_plus_dissipation_matches_gravity(){
   for angle in [0.,15.,30.,60.,85.]{for mu in [0.,0.1,0.5,1.,2.]{
     let r=Ramp{angle_deg:angle,mu_s:mu,mu_k:mu/2.,..ramp()};
     for time in [0.,0.001,1.,10.,100.]{
       let s=r.sample(time).unwrap();
       assert!(s.distance>=0.&&s.distance<=r.length&&s.dissipated>=0.);
       assert!((s.kinetic+s.dissipated-s.drop_energy).abs()<1e-9);
     }
   }}
 }
 #[test] fn at_and_below_static_threshold(){
   let r=Ramp{angle_deg:45.,mu_s:1.,mu_k:0.5,..ramp()};
   let s=r.sample(4.).unwrap();assert!(s.static_contact);assert_eq!(s.end_time,None);assert_eq!(s.distance,0.);
   assert!(!Ramp{angle_deg:45.001,..r}.sample(1.).unwrap().static_contact);
 }
 #[test] fn invalid_coefficients_and_nonfinite_inputs(){
   assert!(Ramp{mu_k:0.4,..ramp()}.sample(1.).is_none());
   assert!(Ramp{mass:f64::NAN,..ramp()}.sample(1.).is_none());
   assert!(ramp().sample(-1.).is_none());
 }
 #[test] fn bounded_obj_faces_and_relative_indices(){
   let tri=b"mtllib /not-read.mtl\nv 0 0 0\nv 1 0 0\nv 1 1 0\nf -3 -2 -1\n";
   let mesh=parse_obj(tri).unwrap();
   assert_eq!(mesh.edges,vec![[0,1],[1,2],[2,0]]);
   assert!(parse_obj(b"v 0 0 0\nv 1 0 0\nv 1 1 0\nf 0 1 2").is_err());
   assert!(parse_obj(b"v NaN 0 0").is_err());
   assert!(parse_obj(&vec![b'x';BYTE_LIMIT+1]).is_err());
 }
}
