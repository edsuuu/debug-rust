struct Section {
    name: String,
    values: Vec<u32>,
}

fn sections() -> Vec<Section> {
    [
        ("Vendas", vec![120, 340, 95]),
        ("Compras", vec![80, 45]),
        ("Frete", vec![18, 22, 31]),
        ("Devolucoes", vec![]),
        ("Servicos", vec![200]),
        ("Impostos", vec![64, 70]),
    ]
    .into_iter()
    .map(|(name, values)| Section {
        name: name.to_string(),
        values,
    })
    .collect()
}

fn peak(values: &[u32]) -> u32 {
    *values.iter().max().unwrap()
}

fn render(section: &Section) -> String {
    format!("{}: pico {}", section.name, peak(&section.values))
}

fn build(sections: &[Section]) -> String {
    let mut report = String::new();
    for section in sections {
        report.push_str(&render(section));
        report.push('\n');
    }
    report
}

fn main() {
    print!("{}", build(&sections()));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn build_handles_empty_section() {
        let sections = [Section {
            name: "Devolucoes".to_string(),
            values: Vec::new(),
        }];
        assert_eq!(build(&sections), "Devolucoes: sem dados\n");
    }
}
