use std::collections::HashMap;

const ORDERS: &str = include_str!("../../dados/orders.csv");

enum Line {
    Comment,
    Order { amount: u32, customer: String },
}

fn parse_line(line: &str) -> Line {
    if line.starts_with('#') {
        return Line::Comment;
    }
    let fields: Vec<&str> = line.split(';').collect();
    let amount = fields[0].parse().expect("valor do pedido não é inteiro");
    let customer = fields[1].to_string();
    Line::Order { amount, customer }
}

fn group_by_customer(csv: &str) -> HashMap<String, u32> {
    let mut totals = HashMap::new();
    for line in csv.lines().skip(1) {
        let parsed = parse_line(line);
        if let Line::Order { amount, customer } = parsed {
            *totals.entry(customer).or_insert(0) += amount;
        }
    }
    totals
}

fn main() {
    let totals = group_by_customer(ORDERS);
    let ana = totals.get("Ana").copied();
    println!("Total da Ana: {}", ana.unwrap_or(0));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ana_total_is_50() {
        let totals = group_by_customer(ORDERS);
        assert_eq!(totals.get("Ana"), Some(&50));
    }
}
