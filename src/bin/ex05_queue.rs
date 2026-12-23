use tokio::sync::mpsc;
use tokio::task::JoinSet;

async fn double(n: u32) -> u32 {
    n * 2
}

async fn produce(tx: mpsc::Sender<u32>, number: u32) {
    let value = double(number).await;
    tx.send(value).await.expect("o consumidor fechou o canal");
}

async fn consumer(mut rx: mpsc::Receiver<u32>) -> u32 {
    let mut total = 0;
    while let Some(value) = rx.recv().await {
        total += value;
    }
    total
}

/// Dobra os pedidos 1, 2 e 3 e soma os resultados.
async fn run() -> u32 {
    let (tx, rx) = mpsc::channel(8);
    let spare = tx.clone();
    let mut producers = JoinSet::new();
    for number in 1..=2 {
        producers.spawn(produce(tx.clone(), number));
    }
    drop(tx);
    producers.join_all().await;
    spare
        .send(double(3).await)
        .await
        .expect("o consumidor fechou o canal");
    consumer(rx).await
}

#[tokio::main(flavor = "multi_thread", worker_threads = 2)]
async fn main() {
    println!("Processo {}: somando os pedidos", std::process::id());
    let total = run().await;
    println!("Total: {total}");
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    #[tokio::test]
    async fn consumer_finishes() {
        let total = tokio::time::timeout(Duration::from_secs(2), run())
            .await
            .expect("o consumidor não terminou em 2 s");
        assert_eq!(total, 12);
    }
}
