use engineering_workbench::{evaluate,inspect,Step,LIMIT,CYCLE};
use std::io::{self,Read};
use engineering_workbench::scene::Ramp;
fn fail(message:&str)->!{
    eprintln!("{{\"error\":\"{message}\"}}");
    std::process::exit(2);
}
fn main(){
    let mut args=std::env::args().skip(1);
    match args.next().as_deref(){
       Some("catalog") if args.next().is_none()=> print!("{}",include_str!("../catalog.json")),
       Some("eval")=>{
           let id=args.next().and_then(|s|s.parse().ok()).unwrap_or_else(||fail("invalid_lab_code"));
           let mut values=Vec::new();
           for v in args{
               let (x,u)=v.split_once(':').unwrap_or_else(||fail("expected_value_colon_unit"));
               if values.len()==4 { fail("too_many_values"); }
               values.push((x.parse().unwrap_or_else(|_|fail("invalid_value")),u.parse().unwrap_or_else(|_|fail("invalid_unit"))));
           }
           let [a,b,c]=evaluate(id,&values).unwrap_or_else(||fail("invalid_model_input"));
           println!("{{\"version\":1,\"lab\":{id},\"outputs_si\":[{a:e},{b:e},{c:e}]}}");
       },
       Some("ramp")=>{
           let nums:Vec<f64>=args.take(8).map(|x|x.parse().unwrap_or_else(|_|fail("invalid_ramp_number"))).collect();
           let [length,angle_deg,mass,gravity,mu_s,mu_k,t]=nums.as_slice() else {fail("expected_length_angle_mass_gravity_mu_s_mu_k_t");};
           let r=Ramp{length:*length,angle_deg:*angle_deg,mass:*mass,gravity:*gravity,mu_s:*mu_s,mu_k:*mu_k};
           let s=r.sample(*t).unwrap_or_else(||fail("invalid_ramp_domain"));
           let end=s.end_time.map_or("null".into(), |x|x.to_string());
           println!("{{\"version\":1,\"distance_m\":{:e},\"speed_m_s\":{:e},\"acceleration_m_s2\":{:e},\"normal_n\":{:e},\"friction_n\":{:e},\"kinetic_j\":{:e},\"dissipated_j\":{:e},\"gravity_released_j\":{:e},\"end_time_s\":{end},\"static_contact\":{},\"effective_time_s\":{:e}}}",s.distance,s.speed,s.acceleration,s.normal,s.friction,s.kinetic,s.dissipated,s.drop_energy,s.static_contact,s.t);
       },
       Some("schedule") if args.next().is_none()=>{
           let mut src=String::new();
           if io::stdin().lock().take(8193).read_to_string(&mut src).is_err()||src.len()>8192 {fail("invalid_or_oversized_input");}
           let mut steps=Vec::new();
           for line in src.lines().filter(|s|!s.trim().is_empty()){
               if steps.len()>=LIMIT{fail("too_many_steps");}
               let v:Vec<u32>=line.split_ascii_whitespace().map(|x|x.parse().unwrap_or_else(|_|fail("invalid_step_integer"))).collect();
               if v.len()!=4{fail("expected_resource_duration_start_predecessor_mask");}
               steps.push(Step{resource:v[0],duration:v[1],start:v[2],after:v[3]});
           }
           match inspect(&steps){
              Err(CYCLE)=>{println!("{{\"version\":1,\"ok\":false,\"error\":\"cycle\"}}"); std::process::exit(1);}
              Err(_)=>fail("invalid_schedule"),
              Ok(r)=>{
                 let valid=r.conflicts.is_empty();
                 let conflicts=r.conflicts.iter().map(|(kind,a,b)|format!("[{kind},{a},{b}]")).collect::<Vec<_>>().join(",");
                 println!("{{\"version\":1,\"ok\":{valid},\"dependency_lower_bound\":{},\"conflicts\":[{conflicts}]}}",r.lower_bound);
                 if !valid { std::process::exit(1); }
              }
           }
       },
       _=>fail("use_catalog_eval_schedule_or_ramp")
    }
}
