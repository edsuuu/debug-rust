const LEDGER: &str = include_str!("../../dados/ledger.csv");
const MOVEMENT_COUNT: u32 = 1000;

#[derive(Clone, Copy)]
enum Kind {
    In,
    Out,
    Refund,
}

#[derive(Clone, Copy)]
struct Movement {
    id: u32,
    kind: Kind,
    quantity: u32,
}

/// Mil movimentos gerados por fórmula, sempre os mesmos, no lugar de um arquivo de estoque.
fn movements() -> Vec<Movement> {
    let mut movements = Vec::new();
    for id in 1..=MOVEMENT_COUNT {
        let kind = if (id + 8) % 325 == 0 {
            Kind::Refund
        } else if id % 3 == 0 {
            Kind::Out
        } else {
            Kind::In
        };
        let quantity = 5 + (id * 7) % 23;
        movements.push(Movement { id, kind, quantity });
    }
    movements
}

fn signed_quantity(movement: Movement) -> i64 {
    let quantity = i64::from(movement.quantity);
    match movement.kind {
        Kind::In => quantity,
        _ => -quantity,
    }
}

fn balances(movements: &[Movement], checkpoints: &[u32]) -> Vec<i64> {
    let mut balance = 0;
    let mut found = Vec::new();
    for &movement in movements {
        balance += signed_quantity(movement);
        if checkpoints.contains(&movement.id) {
            found.push(balance);
        }
    }
    found
}

fn ledger() -> Vec<(u32, i64)> {
    let mut entries = Vec::new();
    for line in LEDGER.lines().skip(1) {
        let (id, balance) = line.split_once(';').expect("linha do livro sem ';'");
        let id = id.parse().expect("id do livro não é inteiro");
        let balance = balance.parse().expect("saldo do livro não é inteiro");
        entries.push((id, balance));
    }
    entries
}

fn main() {
    let (checkpoints, expected): (Vec<u32>, Vec<i64>) = ledger().into_iter().unzip();
    let found = balances(&movements(), &checkpoints);
    for ((id, expected), balance) in checkpoints.iter().zip(expected).zip(found) {
        let difference = balance - expected;
        println!("Conferência {id}: saldo {balance}, livro {expected}, diferença {difference}");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn balances_match_ledger() {
        let (checkpoints, expected): (Vec<u32>, Vec<i64>) = ledger().into_iter().unzip();
        assert_eq!(balances(&movements(), &checkpoints), expected);
    }
}
