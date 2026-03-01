CREATE TABLE `execution_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`ticker` varchar(10),
	`action` enum('BUY','SELL','HOLD') NOT NULL,
	`confidence` int,
	`status` enum('PENDING','RISK_CHECK','ROUTING','FILLED','REJECTED','INFO') NOT NULL,
	`message` text NOT NULL,
	`price` decimal(12,4),
	`signalId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `execution_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `quant_signals` (
	`id` int AUTO_INCREMENT NOT NULL,
	`ticker` varchar(10) NOT NULL,
	`name` varchar(100) NOT NULL,
	`price` decimal(12,4) NOT NULL,
	`priceChange` varchar(20),
	`action` enum('BUY','SELL','HOLD') NOT NULL,
	`confidence` int NOT NULL,
	`targetPrice` decimal(12,4),
	`stopLoss` decimal(12,4),
	`model` varchar(100),
	`factors` json,
	`reasoning` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `quant_signals_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `risk_rule_snapshots` (
	`id` int AUTO_INCREMENT NOT NULL,
	`ruleId` varchar(10) NOT NULL,
	`ruleName` varchar(200) NOT NULL,
	`status` enum('PASS','FAIL') NOT NULL,
	`value` varchar(50),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `risk_rule_snapshots_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `strategy_metrics` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sharpeRatio` float,
	`maxDrawdown` varchar(20),
	`winRate` varchar(20),
	`ytdReturn` varchar(20),
	`profitFactor` float,
	`totalEquity` decimal(16,2),
	`dailyPnL` decimal(16,2),
	`dailyPnLPercent` float,
	`usedMargin` decimal(16,2),
	`buyingPower` decimal(16,2),
	`recordedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `strategy_metrics_id` PRIMARY KEY(`id`)
);
