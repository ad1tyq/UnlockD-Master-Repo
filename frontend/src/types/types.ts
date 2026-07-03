export interface Account {
  id: number;
  name: string;
  balance: number;
}

export interface Transaction {
  id: string;
  sender: string;
  receiver: string;
  amount: number;
  status: "SUCCESS" | "FAILED";
  time: string;
}

export interface TransferForm {
  sender: string;
  receiver: string;
  amount: number | "";
}