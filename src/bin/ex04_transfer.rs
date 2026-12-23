use std::sync::Mutex;
use std::thread;
use std::time::Duration;

fn transfer(from: &Mutex<i64>, to: &Mutex<i64>, amount: i64) {
    let mut source = from.lock().expect("conta de origem envenenada");
    thread::sleep(Duration::from_millis(100));
    let mut target = to.lock().expect("conta de destino envenenada");
    *source -= amount;
    *target += amount;
}

/// Faz as duas transferências ao mesmo tempo e devolve os saldos finais da corrente e da poupança.
fn run_transfers() -> (i64, i64) {
    let checking = Mutex::new(100);
    let savings = Mutex::new(50);
    thread::scope(|scope| {
        thread::Builder::new()
            .name("ida".to_string())
            .spawn_scoped(scope, || transfer(&checking, &savings, 30))
            .expect("não consegui criar a thread ida");
        thread::Builder::new()
            .name("volta".to_string())
            .spawn_scoped(scope, || transfer(&savings, &checking, 10))
            .expect("não consegui criar a thread volta");
    });
    (
        checking.into_inner().expect("conta corrente envenenada"),
        savings.into_inner().expect("poupança envenenada"),
    )
}

fn main() {
    println!(
        "Processo {}: duas transferências em andamento",
        std::process::id()
    );
    let (checking, savings) = run_transfers();
    println!("Corrente: {checking}, poupança: {savings}");
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc;

    #[test]
    fn opposite_transfers_finish() {
        let (sender, receiver) = mpsc::channel();
        thread::spawn(move || sender.send(run_transfers()));
        let balances = receiver
            .recv_timeout(Duration::from_secs(2))
            .expect("as transferências não terminaram em 2 s");
        assert_eq!(balances, (80, 70));
    }
}
